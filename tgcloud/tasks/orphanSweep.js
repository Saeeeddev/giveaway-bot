// Nightly orphan sweep (L5; K-11). Bounded SQL LEFT JOIN deletes only.

import { kv } from 'sdk';
import db, { eq, sql } from 'sdk/db';
import { drafts, giveawayChannels, participants, tokenLedger } from '../schema.js';
import { LIMITS } from '../lib/config.js';
import { WIZARD_TTL_SEC } from '../lib/fsm/wizard.js';

const ORPHAN_REPORT_KEY = 'orphan:report';

export default async function orphanSweep() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const cutoff = nowUnix - WIZARD_TTL_SEC;
  const cap = LIMITS.SWEEP_MAX_SCAN;

  const staleDrafts =
    (await db.all(sql`SELECT id FROM drafts WHERE updated_at < ${cutoff} LIMIT ${cap}`)) ?? [];
  const orphanLinks =
    (await db.all(
      sql`SELECT gc.id FROM giveaway_channels gc LEFT JOIN giveaways g ON g.id = gc.giveaway_id WHERE g.id IS NULL LIMIT ${cap}`,
    )) ?? [];
  const orphanParticipants =
    (await db.all(
      sql`SELECT p.id FROM participants p LEFT JOIN giveaways g ON g.id = p.giveaway_id WHERE g.id IS NULL LIMIT ${cap}`,
    )) ?? [];
  const orphanLedger =
    (await db.all(
      sql`SELECT tl.id FROM token_ledger tl LEFT JOIN users u ON u.id = tl.user_id WHERE u.id IS NULL LIMIT ${cap}`,
    )) ?? [];

  for (const row of staleDrafts) {
    await db.delete(drafts).where(eq(drafts.id, row.id)).run();
  }
  for (const row of orphanLinks) {
    await db.delete(giveawayChannels).where(eq(giveawayChannels.id, row.id)).run();
  }
  for (const row of orphanParticipants) {
    await db.delete(participants).where(eq(participants.id, row.id)).run();
  }
  for (const row of orphanLedger) {
    await db.delete(tokenLedger).where(eq(tokenLedger.id, row.id)).run();
  }
  const report = {
    at: nowUnix,
    drafts: staleDrafts.length,
    links: orphanLinks.length,
    participants: orphanParticipants.length,
    ledger: orphanLedger.length,
  };
  await kv.set(ORPHAN_REPORT_KEY, report);
  return { ok: true, ...report };
}
