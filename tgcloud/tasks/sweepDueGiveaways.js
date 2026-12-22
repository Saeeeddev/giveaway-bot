// Thin due-work scanner (session S3; spec §9.4; L4). Scan + enqueue only.

import { kv, tasks } from 'sdk';
import db, { eq } from 'sdk/db';
import { giveaways } from '../schema.js';
import { LIMITS, KEYS } from '../lib/config.js';
import { planDueGiveaways } from '../lib/giveaways/sweeps.js';

export default async function sweepDueGiveaways() {
  const nowUnix = Math.floor(Date.now() / 1000);
  const cap = LIMITS.SWEEP_MAX_SCAN;
  const scheduled = (await db.select().from(giveaways).where(eq(giveaways.status, 'scheduled')).all()) ?? [];
  const running = (await db.select().from(giveaways).where(eq(giveaways.status, 'running')).all()) ?? [];
  const verifying = (await db.select().from(giveaways).where(eq(giveaways.status, 'verifying')).all()) ?? [];
  const plan = planDueGiveaways(
    {
      scheduled: scheduled.slice(0, cap),
      runningEnd: running.slice(0, cap),
      fallback: running.slice(0, cap),
      verifying: verifying.slice(0, cap),
    },
    nowUnix,
  );
  for (const item of plan.enqueues) {
    await tasks.enqueue(item.task, item.input);
    await kv.incr(KEYS.qKey(item.task), 1);
  }
  return { ok: true, enqueued: plan.enqueues.length };
}
