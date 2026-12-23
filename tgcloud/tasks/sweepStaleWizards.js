// Hourly stale-wizard drop (session S3; spec §6.3). Thin: drafts table only.

import db, { asc, eq, inArray, lte } from 'sdk/db';
import { kv } from 'sdk';
import { drafts, users } from '../schema.js';
import { KEYS, LIMITS } from '../lib/config.js';
import { planStaleWizards } from '../lib/giveaways/sweeps.js';
import { WIZARD_TTL_SEC } from '../lib/fsm/wizard.js';

export default async function sweepStaleWizards() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const cutoff = nowUnix - WIZARD_TTL_SEC;
  const rows =
    (await db
      .select()
      .from(drafts)
      .where(lte(drafts.updatedAt, cutoff))
      .orderBy(asc(drafts.updatedAt))
      .limit(LIMITS.SWEEP_MAX_SCAN)
      .all()) ?? [];
  const userIds = [...new Set(rows.map((row) => row.userId).filter((id) => Number.isInteger(id)))];
  const userRows =
    userIds.length > 0 ? ((await db.select().from(users).where(inArray(users.id, userIds)).all()) ?? []) : [];
  const byId = new Map(userRows.map((u) => [u.id, u]));
  const states = rows.map((row) => {
    const user = byId.get(row.userId);
    return {
      tgId: user ? user.tgId : row.userId,
      userId: row.userId,
      state: { step: row.step, data: row.data || {}, updatedAt: row.updatedAt },
    };
  });
  const plan = planStaleWizards(states, nowUnix, WIZARD_TTL_SEC);
  for (const item of plan.drop) {
    if (item.userId != null) {
      await db.delete(drafts).where(eq(drafts.userId, item.userId)).run();
    }
    if (item.tgId != null) {
      await kv.delete(KEYS.fsmKey(item.tgId));
    }
  }
  return { ok: true, dropped: plan.drop.length };
}
