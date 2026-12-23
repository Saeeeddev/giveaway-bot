// Daily health sweep 03:00 UTC (session S7; spec §17). Thin: plan + alert.

import { api, kv } from 'sdk';
import db, { eq } from 'sdk/db';
import { adminAudit, admins, drafts, giveaways, tokenLedger, users } from '../schema.js';
import { KEYS, SUPER_ADMIN_TG_IDS } from '../lib/config.js';
import { ensureBootstrapSupers, healthAlertText, planHealth } from '../lib/admin.js';
import { createSendLayer } from '../lib/telegram/send.js';

export default async function healthSweep() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const userRows = (await db.select().from(users).all()) ?? [];
  const ledger = (await db.select().from(tokenLedger).all()) ?? [];
  const gwRows = (await db.select().from(giveaways).all()) ?? [];
  const draftRows = (await db.select().from(drafts).all()) ?? [];
  const kvBalances = {};
  for (const user of userRows) {
    const raw = await kv.get(KEYS.tokbalKey(user.id));
    kvBalances[user.id] = Number.isInteger(raw) ? raw : Number(raw) || 0;
  }
  const plan = planHealth({
    users: userRows,
    ledger,
    kvBalances,
    giveaways: gwRows,
    drafts: draftRows,
    nowUnix,
  });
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
  const langByTgId = new Map(userRows.map((row) => [Number(row.tgId), row.lang || 'en']));
  for (const admin of supers) {
    const lang = langByTgId.get(Number(admin.tgId)) || 'en';
    await send.send(admin.tgId, {
      blocks: [{ type: 'paragraph', text: healthAlertText(lang, plan) }],
      replyMarkup: null,
      meta: { screen: 'healthAlert', lang },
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
