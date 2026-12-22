// Hourly stale-wizard drop (session S3; spec §6.3). Thin: drafts table only.

import db, { eq } from 'sdk/db';
import { kv } from 'sdk';
import { drafts, users } from '../schema.js';
import { KEYS } from '../lib/config.js';
import { planStaleWizards } from '../lib/giveaways/sweeps.js';
import { WIZARD_TTL_SEC } from '../lib/fsm/wizard.js';

export default async function sweepStaleWizards() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const rows = (await db.select().from(drafts).all()) ?? [];
  const states = [];
  for (const row of rows) {
    const user = await db.select().from(users).where(eq(users.id, row.userId)).get();
    states.push({
      tgId: user ? user.tgId : row.userId,
      userId: row.userId,
      state: { step: row.step, data: row.data || {}, updatedAt: row.updatedAt },
    });
  }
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
