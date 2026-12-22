// Winner verification planner (session S6; spec §9.5). Pure: no sdk.

import { LIMITS } from '../config.js';
import { CONDITION_KEYS } from './entry.js';
import { continueWinners } from './draw.js';

const SKIP_KEYS = new Set([CONDITION_KEYS.ONE_DEVICE, CONDITION_KEYS.CAPTCHA]);

export function isWinnerVerified(row) {
  return Boolean(row && (row.verified === true || row.verified === 1));
}

export function pendingWinners(winners) {
  return (winners || [])
    .filter((row) => !isWinnerVerified(row) && !row.removedReason)
    .sort((a, b) => a.rank - b.rank);
}

/**
 * 25-per-run cursor over unverified, non-removed winners (L3).
 */
export function planVerifyBatch(winners, cursor = 0, batchSize = LIMITS.VERIFY_WINNERS_BATCH) {
  const pending = pendingWinners(winners);
  const start = Number.isInteger(cursor) && cursor >= 0 ? cursor : 0;
  const size = Number.isInteger(batchSize) && batchSize > 0 ? batchSize : LIMITS.VERIFY_WINNERS_BATCH;
  const slice = pending.slice(start, start + size);
  const next = start + slice.length;
  return {
    slice,
    nextCursor: next < pending.length ? next : null,
    done: next >= pending.length,
    pendingCount: pending.length,
    runsNeeded: pending.length === 0 ? 0 : Math.ceil(pending.length / size),
  };
}

/** Every filter except informational one-device and join-time captcha. */
export function winnerEligible(conditionRows) {
  const rows = Array.isArray(conditionRows) ? conditionRows : [];
  return rows
    .filter((row) => row && !SKIP_KEYS.has(row.key))
    .every((row) => row.met === true);
}

export function removalReason(conditionRows) {
  const failed = (conditionRows || []).find(
    (row) => row && !SKIP_KEYS.has(row.key) && row.met !== true,
  );
  return failed ? failed.key : 'ineligible';
}

export function openRanks(winners, k) {
  const filled = new Set(
    (winners || []).filter((row) => isWinnerVerified(row) && !row.removedReason).map((row) => row.rank),
  );
  const ranks = [];
  for (let rank = 1; rank <= k; rank += 1) {
    if (!filled.has(rank)) ranks.push(rank);
  }
  return ranks;
}

/**
 * Replacement rows for the shortfall, same seed, ranks of removed slots.
 */
export function planRedraw(participantIds, winners, seed, k) {
  const list = winners || [];
  const verified = list.filter((row) => isWinnerVerified(row) && !row.removedReason);
  const need = k - verified.length;
  if (need <= 0) {
    return { need: 0, replacements: [], redrawn: 0 };
  }
  const exclude = new Set(list.map((row) => row.userId));
  const ids = continueWinners(participantIds, k, seed, exclude, need);
  const ranks = openRanks(list, k);
  const replacements = ids.map((userId, index) => ({
    userId,
    rank: ranks[index],
    verified: 0,
  }));
  return { need, replacements, redrawn: replacements.length };
}

