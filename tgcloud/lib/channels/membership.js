// tgcloud/lib/channels/membership.js — required-subscription decision +
// `subs:` memo key (session S1; spec §6.4, §8.10, L10). Pure Node: no sdk.

import { KEYS, LIMITS } from '../config.js';

/** Statuses that satisfy a required subscription (spec §8.10). */
export const MEMBERSHIP_MET = Object.freeze(['member', 'administrator', 'creator']);
const MET = new Set(MEMBERSHIP_MET);

/** Explicitly unmet (left the chat or banned). */
export const MEMBERSHIP_UNMET = Object.freeze(['left', 'kicked']);
const UNMET = new Set(MEMBERSHIP_UNMET);

export const MEMBERSHIP_REASONS = Object.freeze({
  MET: 'met',
  UNMET: 'unmet',
  UNVERIFIABLE: 'unverifiable',
});

/**
 * Memo key builder for getChatMember results (`subs:<userId>:<chatId>`).
 * @param {string|number} userId
 * @param {string|number} chatId
 */
export function membershipMemoKey(userId, chatId) {
  return KEYS.subsKey(userId, chatId);
}

export const MEMBERSHIP_MEMO_TTL_SEC = LIMITS.SUBS_MEMO_TTL_SEC;

/**
 * Invalidate the subscription memo (chat_member join/leave, spec §6.4).
 * We do **not** track users via that event; it only deletes the cache key.
 *
 * @param {{ delete: Function }} cache
 * @param {string|number} userId
 * @param {string|number} chatId
 */
export async function invalidateMembershipMemo(cache, userId, chatId) {
  if (cache === null || typeof cache !== 'object' || typeof cache.delete !== 'function') {
    throw new TypeError('membership cache client is missing delete()');
  }
  return cache.delete(membershipMemoKey(userId, chatId));
}

/**
 * Pure membership decision from a getChatMember result.
 *
 * - member / administrator / creator / restricted (still in chat) → met
 * - left / kicked / not-a-member → unmet
 * - missing result, or bot is not admin so the call is untrustworthy (L10)
 *   → unverifiable (wizard/conditions re-ask; never treat as met)
 *
 * @param {{ status?: string }|null|undefined} member
 * @param {{ botIsAdmin?: boolean }} [opts]
 * @returns {{ met: boolean, reason: string, status: string|null }}
 */
export function membershipStatus(member, { botIsAdmin = true } = {}) {
  if (botIsAdmin === false) {
    return { met: false, reason: MEMBERSHIP_REASONS.UNVERIFIABLE, status: null };
  }
  if (!member || typeof member !== 'object' || typeof member.status !== 'string') {
    return { met: false, reason: MEMBERSHIP_REASONS.UNVERIFIABLE, status: null };
  }
  const status = member.status;
  if (MET.has(status) || status === 'restricted') {
    return { met: true, reason: MEMBERSHIP_REASONS.MET, status };
  }
  if (UNMET.has(status)) {
    return { met: false, reason: MEMBERSHIP_REASONS.UNMET, status };
  }
  return { met: false, reason: MEMBERSHIP_REASONS.UNMET, status };
}

