// Nightly orphan sweep (L5). Thin deletes only.

import db, { eq } from 'sdk/db';
import { drafts, giveawayChannels, giveaways } from '../schema.js';
import { planOrphans } from '../lib/giveaways/sweeps.js';
import { WIZARD_TTL_SEC } from '../lib/fsm/wizard.js';

export default async function orphanSweep() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const draftRows = (await db.select().from(drafts).all()) ?? [];
  const gwRows = (await db.select().from(giveaways).all()) ?? [];
  const links = (await db.select().from(giveawayChannels).all()) ?? [];
  const plan = planOrphans({
    drafts: draftRows,
    giveawayIds: gwRows.map((row) => row.id),
    links,
    nowUnix,
    draftMaxAgeSec: WIZARD_TTL_SEC,
  });
  for (const id of plan.deleteDrafts) {
    await db.delete(drafts).where(eq(drafts.id, id)).run();
  }
  for (const id of plan.deleteLinks) {
    await db.delete(giveawayChannels).where(eq(giveawayChannels.id, id)).run();
  }
  return {
    ok: true,
    drafts: plan.deleteDrafts.length,
    links: plan.deleteLinks.length,
  };
}
