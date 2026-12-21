// tgcloud/lib/users/register.js — inbound user upsert (session S1; spec §5.1
// users/referrals). Pure Node: no sdk. Returns the table-bound operation
// shapes handlers later execute with the injected builder.
//
// Upsert: onConflictDoUpdate on tgId; lastSeen always; isPremium from
// from.is_premium; started=true only on /start (never cleared here).
// referredBy is insert-only — uq_referral / the unique referred_by write
// is the once-ever guard.

import { mapLanguageCode } from './language.js';

/**
 * Build the users-table upsert shape for an inbound `from` object.
 *
 * @param {{ id: number, is_premium?: boolean, language_code?: string }} from
 * @param {{ nowUnix: number, onStart?: boolean, referredBy?: number|null }} opts
 * @returns {{ table: 'users', conflictTarget: 'tgId', insert: object, update: object }}
 */
export function planUserUpsert(from, { nowUnix, onStart = false, referredBy = null } = {}) {
  if (!from || typeof from !== 'object' || !Number.isFinite(from.id)) {
    throw new TypeError('planUserUpsert expects from.id to be a finite Telegram user id');
  }
  if (!Number.isInteger(nowUnix) || nowUnix < 0) {
    throw new TypeError('nowUnix must be a non-negative unix-seconds integer');
  }

  const insert = {
    tgId: from.id,
    lastSeen: nowUnix,
    isPremium: Boolean(from.is_premium),
    lang: mapLanguageCode(from.language_code),
    accountLevel: 0,
    started: Boolean(onStart),
  };
  // referredBy is set once, on insert only (existing users keep their row).
  if (onStart && referredBy != null) insert.referredBy = referredBy;

  const update = {
    lastSeen: nowUnix,
    isPremium: Boolean(from.is_premium),
  };
  if (onStart) update.started = true;

  return {
    table: 'users',
    conflictTarget: 'tgId',
    insert,
    update,
  };
}

/**
 * Referral attribution plan. The unique `invitedId` constraint (uq_referral)
 * is the once-ever guard; referredBy is not patched on conflict.
 *
 * @param {{ referrerId: number, invitedId: number }} ids
 * @returns {{ table: 'referrals', unique: 'uq_referral', insert: object }}
 */
export function planReferralInsert({ referrerId, invitedId }) {
  if (!Number.isFinite(referrerId) || !Number.isFinite(invitedId)) {
    throw new TypeError('planReferralInsert expects finite referrerId and invitedId');
  }
  if (referrerId === invitedId) {
    throw new RangeError('self-referral is not allowed');
  }
  return {
    table: 'referrals',
    unique: 'uq_referral',
    insert: { referrerId, invitedId },
  };
}

function requireUsersTable(usersTable) {
  if (
    usersTable === null ||
    typeof usersTable !== 'object' ||
    typeof usersTable.insert !== 'function'
  ) {
    throw new TypeError('register users table is missing insert()');
  }
  return usersTable;
}

/**
 * Execute the upsert via an injected table-bound builder:
 * `users.insert(row).onConflictDoUpdate({ target, set })`.
 *
 * @param {object} usersTable
 * @param {object} from
 * @param {{ nowUnix: number, onStart?: boolean, referredBy?: number|null }} opts
 */
export async function upsertUser(usersTable, from, opts) {
  const table = requireUsersTable(usersTable);
  const plan = planUserUpsert(from, opts);
  const inserted = table.insert(plan.insert);
  if (inserted === null || typeof inserted !== 'object' || typeof inserted.onConflictDoUpdate !== 'function') {
    throw new TypeError('users.insert() must return onConflictDoUpdate()');
  }
  return inserted.onConflictDoUpdate({
    target: plan.conflictTarget,
    set: plan.update,
  });
}

/**
 * Insert a referral row. Duplicate invitedId is absorbed (unique guard).
 * Returns `{ inserted: true }` or `{ inserted: false, reason: 'duplicate' }`.
 *
 * @param {object} referralsTable table with insert() that throws `{ code: 'UNIQUE' }` on conflict
 * @param {{ referrerId: number, invitedId: number }} ids
 */
export async function insertReferral(referralsTable, ids) {
  if (
    referralsTable === null ||
    typeof referralsTable !== 'object' ||
    typeof referralsTable.insert !== 'function'
  ) {
    throw new TypeError('register referrals table is missing insert()');
  }
  const plan = planReferralInsert(ids);
  try {
    await referralsTable.insert(plan.insert);
    return { inserted: true, plan };
  } catch (error) {
    const code = error && typeof error === 'object' ? error.code : undefined;
    if (code === 'UNIQUE' || code === 'uq_referral') {
      return { inserted: false, reason: 'duplicate', plan };
    }
    throw error;
  }
}
