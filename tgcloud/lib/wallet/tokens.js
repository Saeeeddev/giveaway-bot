// tgcloud/lib/wallet/tokens.js — join / daily / referral grants (session S1;
// spec §8.8, §20 D12). Pure decision math + claim-key builders. Store
// clients are injected. Phase 1 has no spend path.

import { KEYS, TTL } from '../config.js';
import { localCalendarDate } from '../users/timezone.js';
import { planLedgerInsert } from './ledger.js';

/**
 * Per-friend token amount for the Nth attributed referral (1-based count
 * after the new row is inserted).
 *
 * Feature: +1 each friend, 5th +2 more → 3, 10th +5 more → 6.
 * QA §3 forbids the stacked reading of spec §8.8's
 * `1 + (>=5 ? 2) + (>=10 ? 5)` (that would pay 8 on the 10th).
 * Binding table: 1–4 → +1; 5th–9th → +3; 10th+ → +6.
 *
 * @param {number} count
 * @returns {number}
 */
export function referralBonusAmount(count) {
  if (!Number.isInteger(count) || count < 1) return 0;
  if (count >= 10) return 6;
  if (count >= 5) return 3;
  return 1;
}

/**
 * Daily-token claim key for the user's local calendar day (D12).
 * @param {number} giveawayId
 * @param {number} userId
 * @param {string} localDate YYYY-MM-DD
 */
export function dailyClaimKey(giveawayId, userId, localDate) {
  return KEYS.dailyKey(giveawayId, userId, localDate);
}

/**
 * True when this (giveaway, user, local-day) has not yet been claimed.
 * A rolling 24 h window is **not** used — same local date → denied, next
 * local date → allowed (spec §8.8; D12).
 *
 * @param {unknown} existingClaim kv.get result (`null`/undefined = missing)
 * @returns {boolean}
 */
export function isDailyClaimAllowed(existingClaim) {
  return existingClaim === null || existingClaim === undefined;
}

/**
 * Plan a +1 join-token ledger row.
 * @param {{ userId: number, giveawayId: number }} ids
 */
export function grantJoinToken(ids) {
  return planLedgerInsert({
    userId: ids.userId,
    giveawayId: ids.giveawayId,
    reason: 'join',
    amount: 1,
  });
}

/**
 * Plan a daily-token grant for the user-local calendar day.
 *
 * @param {{ userId: number, giveawayId: number, nowUnix: number, tzOffsetMin: number }} args
 * @returns {{ allowed: boolean, localDate: string, key: string, ttl: number, ledger: object|null }}
 */
export function grantDailyToken({ userId, giveawayId, nowUnix, tzOffsetMin, existingClaim }) {
  const localDate = localCalendarDate(nowUnix, tzOffsetMin);
  const key = dailyClaimKey(giveawayId, userId, localDate);
  if (!isDailyClaimAllowed(existingClaim)) {
    return {
      allowed: false,
      localDate,
      key,
      ttl: TTL.dailyKey,
      ledger: null,
    };
  }
  return {
    allowed: true,
    localDate,
    key,
    ttl: TTL.dailyKey,
    ledger: planLedgerInsert({
      userId,
      giveawayId,
      reason: 'daily',
      amount: 1,
    }),
  };
}

/**
 * Plan the referral bonus for the referrer after `count` attributed friends.
 *
 * @param {{ referrerId: number, count: number, invitedId?: number }} args
 */
export function grantReferralBonus({ referrerId, count, invitedId }) {
  const amount = referralBonusAmount(count);
  if (amount <= 0) {
    return { amount: 0, ledger: null, invitedId: invitedId ?? null };
  }
  return {
    amount,
    invitedId: invitedId ?? null,
    ledger: planLedgerInsert({
      userId: referrerId,
      reason: 'referral',
      amount,
    }),
  };
}

/**
 * Phase 1: tokens are not spent. Reserved so a later spend path has a name.
 * @returns {never}
 */
export function spendToken() {
  throw Object.assign(new Error('NOT_IMPLEMENTED'), { code: 'NOT_IMPLEMENTED' });
}

/**
 * Execute a grant: kv.add the claim (when present), insert the ledger row,
 * kv.incr the display counter. Claim-first so retries cannot double-grant.
 *
 * @param {{ kv: { add?: Function, incr: Function }, tokenLedger: { insert: Function } }} store
 * @param {{ claimKey?: string, claimTtl?: number|null, ledger: object, userId: number }} grant
 */
export async function applyGrant(store, grant) {
  if (!store || typeof store !== 'object') {
    throw new TypeError('applyGrant expects a store');
  }
  if (grant.claimKey) {
    if (typeof store.kv.add !== 'function') {
      throw new TypeError('applyGrant kv.add() is required for claimed grants');
    }
    const claimed = await store.kv.add(
      grant.claimKey,
      1,
      grant.claimTtl == null ? undefined : { ttl: grant.claimTtl },
    );
    if (!claimed) return { applied: false, reason: 'already_claimed' };
  }
  await store.tokenLedger.insert(grant.ledger.insert);
  await store.kv.incr(KEYS.tokbalKey(grant.userId), grant.ledger.insert.amount);
  return { applied: true };
}
