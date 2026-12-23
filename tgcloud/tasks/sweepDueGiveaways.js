// Thin due-work scanner (session S3; spec §9.4; L4). Scan + enqueue only.

import { kv, tasks } from 'sdk';
import db, { and, asc, eq, lte } from 'sdk/db';
import { giveaways } from '../schema.js';
import { LIMITS } from '../lib/config.js';
import { planDueGiveaways } from '../lib/giveaways/sweeps.js';
import { DRAW_RETRY_GRACE_SEC } from '../lib/giveaways/draw.js';
import { trackEnqueue } from '../lib/queues.js';

const MAX_ENQUEUES_PER_RUN = 10;

export default async function sweepDueGiveaways() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const cap = Math.min(LIMITS.SWEEP_MAX_SCAN, MAX_ENQUEUES_PER_RUN);
  const scheduled =
    (await db
      .select()
      .from(giveaways)
      .where(and(eq(giveaways.status, 'scheduled'), lte(giveaways.scheduledAt, nowUnix)))
      .orderBy(asc(giveaways.scheduledAt))
      .limit(cap)
      .all()) ?? [];
  const runningEnd =
    (await db
      .select()
      .from(giveaways)
      .where(and(eq(giveaways.status, 'running'), lte(giveaways.endAt, nowUnix)))
      .orderBy(asc(giveaways.endAt))
      .limit(cap)
      .all()) ?? [];
  const fallback =
    (await db
      .select()
      .from(giveaways)
      .where(and(eq(giveaways.status, 'running'), lte(giveaways.fallbackAt, nowUnix)))
      .orderBy(asc(giveaways.fallbackAt))
      .limit(cap)
      .all()) ?? [];
  const verifying =
    (await db
      .select()
      .from(giveaways)
      .where(and(eq(giveaways.status, 'verifying'), lte(giveaways.drawRetryAt, nowUnix - DRAW_RETRY_GRACE_SEC)))
      .orderBy(asc(giveaways.drawRetryAt))
      .limit(cap)
      .all()) ?? [];
  const plan = planDueGiveaways({ scheduled, runningEnd, fallback, verifying }, nowUnix);
  const batch = plan.enqueues.slice(0, MAX_ENQUEUES_PER_RUN);
  for (const item of batch) {
    await tasks.enqueue(item.task, item.input);
    await trackEnqueue(kv, item.task);
  }
  return { ok: true, enqueued: batch.length, deferred: Math.max(0, plan.enqueues.length - batch.length) };
}
