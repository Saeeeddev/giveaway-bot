// Owner cancel, link trackers, lost-admin ladder (session S4; §8.4, §8.7, §15.1).
// Pure: no sdk.

import { KEYS, LIMITS } from '../config.js';
import { ownershipCheck } from '../security/guards.js';

const ACTIVE = Object.freeze(['scheduled', 'running']);
const DAY_SEC = 86400;
const RETRY_DELAY_SEC = 23 * 60 * 60;

export function authorizeOwner(giveaway, actorId) {
  if (!giveaway) return { ok: false, reason: 'missing' };
  if (!ownershipCheck(giveaway.ownerId, actorId)) {
    return { ok: false, reason: 'not_owner' };
  }
  return { ok: true };
}

export const CANCEL_STATUSES = ACTIVE;

/**
 * Guarded cancel: UPDATE … WHERE status IN ('scheduled','running').
 */
export function planCancel(giveaway, nowUnix) {
  if (!giveaway || giveaway.id == null) return { ok: false, reason: 'missing' };
  if (!ACTIVE.includes(giveaway.status)) {
    return { ok: false, reason: 'not_cancellable' };
  }
  return {
    ok: true,
    where: { id: giveaway.id, statusIn: ACTIVE },
    set: { status: 'cancelled', updatedAt: nowUnix },
    enqueueNotify: true,
  };
}

export function applyGuardedRows(rowsAffected) {
  return Number(rowsAffected) > 0;
}

/**
 * Referral-derived join stats for this giveaway (participants ⋈ users.referredBy).
 * @param {Array<{ userId: number }>} participants
 * @param {Record<string, { id: number, referredBy?: number, firstName?: string, username?: string }>} usersById
 */
export function aggregateLinkTrackers(participants, usersById = {}) {
  const rows = Array.isArray(participants) ? participants : [];
  const perReferrer = new Map();
  let referred = 0;
  for (const p of rows) {
    const user = usersById[p.userId] || usersById[String(p.userId)];
    const referrerId = user && user.referredBy != null ? user.referredBy : null;
    if (referrerId == null) continue;
    referred += 1;
    const bucket = perReferrer.get(referrerId) || { referrerId, count: 0 };
    bucket.count += 1;
    perReferrer.set(referrerId, bucket);
  }
  const list = [...perReferrer.values()].sort((a, b) => b.count - a.count);
  for (const item of list) {
    const ref = usersById[item.referrerId] || usersById[String(item.referrerId)] || {};
    item.label = ref.username ? `@${ref.username}` : ref.firstName || String(item.referrerId);
  }
  return {
    referredCount: referred,
    referrerCount: list.length,
    referrers: list,
    empty: referred === 0,
  };
}

export function lostAdminStateKey(giveawayId) {
  return KEYS.lostAdminKey(giveawayId);
}

export function planNotifyCancelled(participants, cursor = 0, batchSize = 25) {
  const list = Array.isArray(participants) ? participants : [];
  const start = Number.isInteger(cursor) && cursor >= 0 ? cursor : 0;
  const size = Number.isInteger(batchSize) && batchSize > 0 ? batchSize : 25;
  const slice = list.slice(start, start + size);
  const next = start + slice.length;
  return {
    userIds: slice.map((p) => p.userId ?? p.tgId).filter((id) => id != null),
    nextCursor: next < list.length ? next : null,
    done: next >= list.length,
  };
}

/**
 * Bot kicked from the host channel: DM owner, persist firstAt, enqueue daily retry.
 */
export function planLostAdminOnKick({ giveaways = [], nowUnix, existing = {} } = {}) {
  const actions = [];
  for (const giveaway of giveaways) {
    if (!ACTIVE.includes(giveaway.status)) continue;
    const prev = existing[giveaway.id] || existing[String(giveaway.id)] || {};
    const firstAt = Number.isInteger(prev.firstAt) ? prev.firstAt : nowUnix;
    actions.push({
      giveawayId: giveaway.id,
      ownerId: giveaway.ownerId,
      kvSet: { firstAt, lastDmAt: nowUnix },
      dm: true,
      enqueueRetry: { task: 'retryLostAdmin', input: { giveawayId: giveaway.id }, delay: RETRY_DELAY_SEC },
    });
  }
  return { actions };
}

export function planLostAdminRetry({ giveaway, kvState, nowUnix, isBotAdmin }) {
  if (isBotAdmin) {
    return { action: 'resume', kvDelete: true };
  }
  const firstAt = kvState && Number.isInteger(kvState.firstAt) ? kvState.firstAt : nowUnix;
  const ageDays = Math.floor((nowUnix - firstAt) / DAY_SEC);
  if (ageDays >= LIMITS.LOST_ADMIN_DAYS) {
    const cancel = planCancel(giveaway, nowUnix);
    return {
      action: 'cancel',
      ...cancel,
      notice: true,
      kvDelete: true,
    };
  }
  const lastDmAt = kvState && Number.isInteger(kvState.lastDmAt) ? kvState.lastDmAt : 0;
  const dm = nowUnix - lastDmAt >= DAY_SEC;
  return {
    action: 'retry',
    dm,
    kvSet: { firstAt, lastDmAt: dm ? nowUnix : lastDmAt },
    enqueueRetry: { task: 'retryLostAdmin', input: { giveawayId: giveaway.id }, delay: RETRY_DELAY_SEC },
  };
}
