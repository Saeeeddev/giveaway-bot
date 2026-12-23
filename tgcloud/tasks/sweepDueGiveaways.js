// Thin due-work scanner (session S3; spec §9.4; L4). Scan + enqueue only.

import { kv, tasks } from 'sdk';
import db, { and, eq, isNotNull, lte } from 'sdk/db';
import { giveaways } from '../schema.js';
import { LIMITS, KEYS } from '../lib/config.js';
import { planDueGiveaways, planSweepScan, VERIFY_GRACE_SEC } from '../lib/giveaways/sweeps.js';

export default async function sweepDueGiveaways() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const cap = LIMITS.SWEEP_MAX_SCAN;
  const scheduled =
    (await db
      .select()
      .from(giveaways)
      .where(and(eq(giveaways.status, 'scheduled'), lte(giveaways.scheduledAt, nowUnix)))
      .limit(cap)
      .all()) ?? [];
  const runningEnd =
    (await db
      .select()
      .from(giveaways)
      .where(and(eq(giveaways.status, 'running'), isNotNull(giveaways.endAt), lte(giveaways.endAt, nowUnix)))
      .limit(cap)
      .all()) ?? [];
  const fallback =
    (await db
      .select()
      .from(giveaways)
      .where(
        and(eq(giveaways.status, 'running'), isNotNull(giveaways.fallbackAt), lte(giveaways.fallbackAt, nowUnix)),
      )
      .limit(cap)
      .all()) ?? [];
  const verifying =
    (await db
      .select()
      .from(giveaways)
      .where(
        and(
          eq(giveaways.status, 'verifying'),
          isNotNull(giveaways.drawRetryAt),
          lte(giveaways.drawRetryAt, nowUnix - VERIFY_GRACE_SEC),
        ),
      )
      .limit(cap)
      .all()) ?? [];
  const scanned = planSweepScan(
    {
      scheduled,
      running: [...runningEnd, ...fallback],
      verifying,
    },
    nowUnix,
    cap,
  );
  const plan = planDueGiveaways(scanned, nowUnix);
  for (const item of plan.enqueues) {
    await tasks.enqueue(item.task, item.input);
    await kv.incr(KEYS.qKey(item.task), 1);
  }
  return { ok: true, enqueued: plan.enqueues.length };
}
