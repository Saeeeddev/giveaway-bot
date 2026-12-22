// Nightly orphan sweep (L5; K-11). Thin deletes only.

import { kv } from 'sdk';
import db, { eq } from 'sdk/db';
import { drafts, giveawayChannels, giveaways, participants, tokenLedger, users } from '../schema.js';
import { planOrphans } from '../lib/giveaways/sweeps.js';
import { WIZARD_TTL_SEC } from '../lib/fsm/wizard.js';

const ORPHAN_REPORT_KEY = 'orphan:report';

export default async function orphanSweep() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const draftRows = (await db.select().from(drafts).all()) ?? [];
  const gwRows = (await db.select().from(giveaways).all()) ?? [];
  const links = (await db.select().from(giveawayChannels).all()) ?? [];
  const participantRows = (await db.select().from(participants).all()) ?? [];
  const userRows = (await db.select().from(users).all()) ?? [];
  const ledgerRows = (await db.select().from(tokenLedger).all()) ?? [];
  const plan = planOrphans({
    drafts: draftRows,
    giveawayIds: gwRows.map((row) => row.id),
    links,
    participants: participantRows,
    userIds: userRows.map((row) => row.id),
    ledger: ledgerRows,
    nowUnix,
    draftMaxAgeSec: WIZARD_TTL_SEC,
  });
  for (const id of plan.deleteDrafts) {
    await db.delete(drafts).where(eq(drafts.id, id)).run();
  }
  for (const id of plan.deleteLinks) {
    await db.delete(giveawayChannels).where(eq(giveawayChannels.id, id)).run();
  }
  for (const id of plan.deleteParticipants) {
    await db.delete(participants).where(eq(participants.id, id)).run();
  }
  for (const id of plan.deleteLedger) {
    await db.delete(tokenLedger).where(eq(tokenLedger.id, id)).run();
  }
  const report = {
    at: nowUnix,
    drafts: plan.deleteDrafts.length,
    links: plan.deleteLinks.length,
    participants: plan.deleteParticipants.length,
    ledger: plan.deleteLedger.length,
  };
  await kv.set(ORPHAN_REPORT_KEY, report);
  return { ok: true, ...report };
}
