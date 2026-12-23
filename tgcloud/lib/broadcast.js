// Broadcast worker planner (session S7; spec §10.1). Pure: no sdk.

import { KEYS, LIMITS, TTL } from './config.js';

export const BROADCAST_BATCH = LIMITS.BROADCAST_BATCH;
export const BROADCAST_PAUSE_SEC = Math.max(1, Math.round(LIMITS.BROADCAST_PAUSE_MS / 1000));
export const BROADCAST_LOCK_TTL = TTL.lockBroadcastKey;
export const BROADCAST_SENT_TTL = 259200;
export const MAX_BROADCAST_RETRY = 8;

export function jobStateKey(jobId) {
  return KEYS.broadcastStateKey(jobId);
}

export function jobLockKey(jobId) {
  return KEYS.lockBroadcastKey(jobId);
}

export function userSentKey(jobId, userId) {
  return KEYS.sentKey(`broadcast:${jobId}`, userId);
}

export function isStartCursor(cursor) {
  return !Number.isInteger(cursor) || cursor === 0;
}

export function eligibleBroadcastUsers(users) {
  return (users || [])
    .filter((user) => user && (user.started === 1 || user.started === true) && !user.blocked)
    .sort((a, b) => a.id - b.id);
}

export function nextBroadcastBatch(users, cursor = 0, size = BROADCAST_BATCH) {
  const after = Number.isInteger(cursor) ? cursor : 0;
  const eligible = eligibleBroadcastUsers(users).filter((user) => user.id > after);
  const batch = eligible.slice(0, size);
  return {
    batch,
    lastId: batch.length ? batch[batch.length - 1].id : after,
    empty: batch.length === 0,
  };
}

export function freshJobState(text, nowUnix) {
  return {
    cursor: 0,
    sent: 0,
    failed: 0,
    done: false,
    cancelled: false,
    text: typeof text === 'string' ? text : '',
    startedAt: nowUnix,
  };
}

export function applyJobPatch(job, patch) {
  return { ...(job || {}), ...patch };
}

/**
 * Decide lock / skip / chain for one chunk. Side effects stay in the runner.
 */
export function planBroadcastLock(cursor, attempt = 0) {
  if (isStartCursor(cursor) && !attempt) {
    return { mode: 'add', ttl: BROADCAST_LOCK_TTL };
  }
  return { mode: 'set', ttl: BROADCAST_LOCK_TTL };
}

export function planAfterBatch({ empty, lastId, job }) {
  if (job && (job.cancelled || job.done)) {
    return { action: 'stop' };
  }
  if (empty) {
    return { action: 'done' };
  }
  return {
    action: 'chain',
    cursor: lastId,
    delay: BROADCAST_PAUSE_SEC,
  };
}

export function planRetrySameCursor(cursor, retryAfter, attempt = 0) {
  if (Number.isInteger(attempt) && attempt >= MAX_BROADCAST_RETRY) {
    return { action: 'stop', reason: 'max_retries', cursor };
  }
  const wait = Number.isInteger(retryAfter) && retryAfter > 0 ? retryAfter + 1 : 1;
  return { action: 'retry', cursor, delay: wait };
}
