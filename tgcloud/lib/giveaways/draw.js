// Draw claim, commit-then-reveal, and same-seed continuation (session S6;
// spec §9.1, §9.2, §9.5). Pure: no sdk.

import { LIMITS } from '../config.js';
import {
  commitHash,
  createRng,
  fisherYatesSample,
  replay,
  sha256Hex,
} from '../security/draw.js';

export const DRAW_RETRY_GRACE_SEC = 600;

/** SHA-256 of the ordered participant id list (replay input fingerprint). */
export function idsHash(ids) {
  const list = Array.isArray(ids) ? ids : [];
  return sha256Hex(list.map((id) => String(id)).join(','));
}

/**
 * Spec §9.1 claim predicate:
 * status IN ('running','scheduled') OR (status = 'verifying' AND
 * COALESCE(drawRetryAt, 0) < now - 600)
 */
export function canClaimDraw(giveaway, nowUnix) {
  if (!giveaway || giveaway.id == null) return false;
  if (giveaway.status === 'running' || giveaway.status === 'scheduled') return true;
  if (giveaway.status === 'verifying') {
    const at = Number.isInteger(giveaway.drawRetryAt) ? giveaway.drawRetryAt : 0;
    return at < nowUnix - DRAW_RETRY_GRACE_SEC;
  }
  return false;
}

export function claimDrawPatch(nowUnix) {
  return { status: 'verifying', drawRetryAt: nowUnix };
}

/**
 * Page participant rows in idx_part_gw order (giveawayId, id ASC).
 * @param {Array<{ id: number, userId: number }>} rows
 * @param {number} cursorId last id (0 = start)
 * @param {number} [pageSize]
 */
export function pageParticipantIds(rows, cursorId, pageSize = LIMITS.DRAW_PAGE_SIZE) {
  const sorted = [...(rows || [])].sort((a, b) => a.id - b.id);
  const after = Number.isInteger(cursorId) && cursorId > 0 ? cursorId : 0;
  const rest = sorted.filter((row) => row.id > after);
  const page = rest.slice(0, pageSize);
  const last = page.length ? page[page.length - 1].id : null;
  const more = rest.length > page.length;
  return {
    ids: page.map((row) => row.userId),
    nextCursor: more ? last : null,
    pageSize,
  };
}

/**
 * Concatenate cursor pages until exhausted (order-stability helper).
 */
export function accumulateParticipantIds(rows, pageSize = LIMITS.DRAW_PAGE_SIZE) {
  const ids = [];
  let cursor = 0;
  for (;;) {
    const page = pageParticipantIds(rows, cursor, pageSize);
    ids.push(...page.ids);
    if (page.nextCursor == null) break;
    cursor = page.nextCursor;
  }
  return ids;
}

/**
 * Commit-then-reveal plan. Hash is computed before the revealed phase object
 * is assembled. Winners = first min(n,k) of fisherYatesSample.
 */
export function planDrawSelection(participantIds, winnerCount, seed, giveawayId, nowUnix) {
  const ids = Array.isArray(participantIds) ? participantIds.slice() : [];
  const n = ids.length;
  const requested = Number.isInteger(winnerCount) && winnerCount > 0 ? winnerCount : 0;
  const k = Math.min(n, requested);
  const hash = commitHash(seed, giveawayId, n);
  const committed = {
    phase: 'committed',
    seed,
    commitHash: hash,
    n,
    startedAt: nowUnix,
  };
  const sampled = fisherYatesSample(ids, k, seed);
  const winnerIds = sampled.slice(0, k);
  const winners = winnerIds.map((userId, index) => ({
    userId,
    rank: index + 1,
    verified: 0,
  }));
  const revealed = {
    phase: 'revealed',
    seed,
    commitHash: hash,
    n,
    startedAt: nowUnix,
    idsHash: idsHash(ids),
    winnerCount: k,
    redrawn: 0,
    fewerParticipants: n < requested,
  };
  return {
    n,
    k,
    fewerParticipants: n < requested,
    committed,
    revealed,
    winners,
    sampled,
  };
}

/**
 * Same-seed Fisher-Yates continuation: first `k` slots match the original
 * sample; further slots are the replacement pool (spec §9.5).
 */
export function continueWinners(participantIds, k, seed, exclude, need) {
  if (!Number.isInteger(need) || need <= 0) return [];
  const ids = Array.isArray(participantIds) ? participantIds : [];
  const n = ids.length;
  const kk = Math.min(k, n);
  const working = ids.slice();
  const rng = createRng(seed);
  for (let i = 0; i < n; i += 1) {
    const j = i + rng.randBelow(n - i);
    const tmp = working[i];
    working[i] = working[j];
    working[j] = tmp;
  }
  const skip = exclude instanceof Set ? exclude : new Set(exclude || []);
  const out = [];
  for (let i = kk; i < working.length && out.length < need; i += 1) {
    const id = working[i];
    if (skip.has(id)) continue;
    out.push(id);
    skip.add(id);
  }
  return out;
}

export function replayWinners(participantIds, k, seed) {
  const kk = Math.min(k, participantIds.length);
  return replay(seed, participantIds, kk).slice(0, kk);
}

export { fisherYatesSample, replay, commitHash };
