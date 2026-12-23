// Daily health sweep 03:00 UTC (session S7; spec §17). Bounded SQL + getMany.

import { api, kv } from 'sdk';
import db, { eq, sql } from 'sdk/db';
import { adminAudit, admins } from '../schema.js';
import { KEYS, SUPER_ADMIN_TG_IDS } from '../lib/config.js';
import { STUCK_VERIFYING_SEC, ensureBootstrapSupers } from '../lib/admin.js';
import { WIZARD_TTL_SEC } from '../lib/fsm/wizard.js';
import { reconciliationPredicate } from '../lib/wallet/ledger.js';
import { createSendLayer } from '../lib/telegram/send.js';

const HEALTH_SAMPLE_LIMIT = 100;

export default async function healthSweep() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const ledgerTotals =
    (await db.all(
      sql`SELECT user_id AS userId, COALESCE(SUM(amount), 0) AS total FROM token_ledger GROUP BY user_id LIMIT ${HEALTH_SAMPLE_LIMIT}`,
    )) ?? [];
  const kvKeys = ledgerTotals.map((row) => KEYS.tokbalKey(row.userId));
  const kvValues =
    kvKeys.length > 0 && typeof kv.getMany === 'function'
      ? await kv.getMany(kvKeys)
      : await Promise.all(kvKeys.map((key) => kv.get(key)));
  const drifts = [];
  for (let i = 0; i < ledgerTotals.length; i += 1) {
    const row = ledgerTotals[i];
    const raw = kvValues[i];
    const kvBal = Number.isInteger(raw) ? raw : Number(raw) || 0;
    const sum = Number(row.total) || 0;
    const pred = reconciliationPredicate(kvBal, sum);
    if (!pred.reconciled) {
      drifts.push({ userId: row.userId, drift: pred.drift, kv: kvBal, ledger: sum });
    }
  }

  const stuckBefore = nowUnix - STUCK_VERIFYING_SEC;
  const stuckRows =
    (await db.all(
      sql`SELECT id FROM giveaways WHERE status = 'verifying' AND COALESCE(draw_retry_at, 0) <= ${stuckBefore} LIMIT ${HEALTH_SAMPLE_LIMIT}`,
    )) ?? [];
  const draftBefore = nowUnix - WIZARD_TTL_SEC;
  const draftRows =
    (await db.all(
      sql`SELECT id FROM drafts WHERE updated_at < ${draftBefore} LIMIT ${HEALTH_SAMPLE_LIMIT}`,
    )) ?? [];

  const plan = {
    drifts,
    stuckVerifying: stuckRows.map((row) => row.id),
    staleDrafts: draftRows.map((row) => row.id),
    alert: drifts.length > 0 || stuckRows.length > 0,
  };
  await kv.set('health:last', { at: nowUnix, ...plan });
  if (!plan.alert) return { ok: true, alert: false, ...plan };

  await ensureBootstrapSupers({
    async getAdmin(tgId) {
      return db.select().from(admins).where(eq(admins.tgId, tgId)).get();
    },
    async addAdmin(row) {
      await db.insert(admins).values(row).run();
    },
    async updateAdminRole(tgId, role) {
      await db.update(admins).set({ role }).where(eq(admins.tgId, tgId)).run();
    },
  });
  const fromDb = ((await db.select().from(admins).where(eq(admins.role, 'super')).all()) ?? []).filter(
    (row) => row && row.tgId,
  );
  const seen = new Set(fromDb.map((row) => Number(row.tgId)));
  const supers = fromDb.slice();
  for (const tgId of SUPER_ADMIN_TG_IDS) {
    if (!seen.has(Number(tgId))) supers.push({ tgId });
  }
  const send = createSendLayer(api);
  const text = `Health: drift ${plan.drifts.length}, stuck verifying ${plan.stuckVerifying.length}, stale drafts ${plan.staleDrafts.length}`;
  for (const admin of supers) {
    await send.send(admin.tgId, {
      blocks: [{ type: 'paragraph', text }],
      replyMarkup: null,
      meta: { screen: 'healthAlert', lang: 'en' },
    });
  }
  try {
    await db.insert(adminAudit).values({
      adminTgId: 0,
      action: 'health_alert',
      payload: { drifts: plan.drifts.length, stuck: plan.stuckVerifying, drafts: plan.staleDrafts },
    });
  } catch {
    await kv.incr(KEYS.errKey('healthSweep'), 1);
  }
  return { ok: true, alert: true, ...plan };
}
