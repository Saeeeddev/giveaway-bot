// Injected-adapter broadcast chunk (session S7; spec §10.1). No sdk.

import { SEND_ACTIONS } from '../telegram/send.js';
import {
  BROADCAST_SENT_TTL,
  jobLockKey,
  jobStateKey,
  nextBroadcastBatch,
  planAfterBatch,
  planBroadcastLock,
  planRetrySameCursor,
  userSentKey,
} from '../broadcast.js';

function nowOf(deps) {
  if (typeof deps.now === 'function') return deps.now();
  return Math.floor(Date.now() / 1000);
}

export async function runBroadcastChunk(input, deps) {
  const jobId = input && input.jobId != null ? String(input.jobId) : '';
  const cursor = Number.isInteger(input.cursor) ? input.cursor : 0;
  const attempt = Number.isInteger(input.attempt) ? input.attempt : 0;
  const text = typeof input.text === 'string' ? input.text : '';
  if (!jobId) return { ok: false, reason: 'bad_job' };

  const stateKey = jobStateKey(jobId);
  const job = (await deps.kv.get(stateKey, { consistent: true })) || null;
  if (!job || job.cancelled || job.done) {
    return { ok: true, skipped: true, reason: job && job.cancelled ? 'cancelled' : 'done' };
  }

  const lock = planBroadcastLock(cursor, attempt);
  const lockKey = jobLockKey(jobId);
  if (lock.mode === 'add') {
    const claimed = await deps.kv.add(lockKey, 1, { ttl: lock.ttl });
    if (claimed === false) return { ok: true, skipped: true, reason: 'locked' };
  } else if (typeof deps.kv.set === 'function') {
    await deps.kv.set(lockKey, 1, { ttl: lock.ttl });
  }

  const users = typeof deps.listBroadcastUsers === 'function' ? await deps.listBroadcastUsers(cursor) : [];
  const page = nextBroadcastBatch(users, cursor);
  let sent = job.sent || 0;
  let failed = job.failed || 0;
  const body = job.text || text;

  for (const user of page.batch) {
    const claimKey = userSentKey(jobId, user.id);
    const once = await deps.kv.add(claimKey, 1, { ttl: BROADCAST_SENT_TTL });
    if (once === false) continue;
    const screen = {
      blocks: [{ type: 'paragraph', text: body }],
      replyMarkup: null,
      meta: { screen: 'broadcast', lang: user.lang || 'en' },
    };
    try {
      const result = await deps.sendDm(user.tgId, screen);
      if (result && result.ok === false && result.action === SEND_ACTIONS.RETRY) {
        const retry = planRetrySameCursor(cursor, result.retryAfter, attempt);
        if (retry.action === 'stop') {
          failed += 1;
          if (typeof deps.recordBroadcastError === 'function') {
            await deps.recordBroadcastError({ jobId, userId: user.id, error: 'max_retries' });
          }
          continue;
        }
        if (typeof deps.kv.delete === 'function') await deps.kv.delete(claimKey);
        const latest = (await deps.kv.get(stateKey, { consistent: true })) || job;
        if (latest && (latest.cancelled || latest.done)) {
          if (typeof deps.kv.delete === 'function') await deps.kv.delete(lockKey);
          return { ok: true, stopped: true, cancelled: Boolean(latest.cancelled), sent, failed };
        }
        await deps.kv.set(stateKey, { ...latest, sent, failed, cursor });
        if (typeof deps.enqueue === 'function') {
          await deps.enqueue(
            'broadcastChunk',
            { jobId, text: body, cursor: retry.cursor, attempt: attempt + 1 },
            { delay: retry.delay },
          );
        }
        return { ok: true, retry: true, cursor, delay: retry.delay };
      }
      if (result && result.ok === false && result.action === SEND_ACTIONS.BLOCKED) {
        if (typeof deps.markBlocked === 'function') await deps.markBlocked(user.id);
        failed += 1;
        continue;
      }
      if (result && result.ok === false) {
        failed += 1;
        if (typeof deps.recordBroadcastError === 'function') {
          await deps.recordBroadcastError({ jobId, userId: user.id, error: result.action || 'send_failed' });
        }
        continue;
      }
      sent += 1;
    } catch (error) {
      failed += 1;
      if (typeof deps.recordBroadcastError === 'function') {
        await deps.recordBroadcastError({ jobId, userId: user.id, error: error && error.message });
      }
    }
  }

  const latest = (await deps.kv.get(stateKey, { consistent: true })) || job;
  const next = planAfterBatch({
    empty: page.empty,
    lastId: page.lastId,
    job: { ...latest, sent, failed },
  });
  if (next.action === 'stop') {
    await deps.kv.set(stateKey, { ...latest, sent, failed, cursor: page.lastId });
    if (typeof deps.kv.delete === 'function') await deps.kv.delete(lockKey);
    return { ok: true, stopped: true, cancelled: Boolean(latest && latest.cancelled), sent, failed };
  }
  if (next.action === 'done') {
    await deps.kv.set(stateKey, { ...latest, sent, failed, done: true, cursor: page.lastId });
    if (typeof deps.kv.delete === 'function') await deps.kv.delete(lockKey);
    return { ok: true, done: true, sent, failed };
  }
  await deps.kv.set(stateKey, { ...latest, sent, failed, cursor: page.lastId, done: false });
  if (typeof deps.enqueue === 'function') {
    await deps.enqueue(
      'broadcastChunk',
      { jobId, text: body, cursor: page.lastId },
      { delay: next.delay },
    );
  }
  return { ok: true, chained: true, cursor: page.lastId, sent, failed, nowUnix: nowOf(deps) };
}
