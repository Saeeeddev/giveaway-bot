// tgcloud/lib/wallet/ledger.js — append-only token ledger (session S1;
// spec §8.8, §9.6). Pure Node: no sdk. This file MUST NOT contain
// update/delete paths against token_ledger (QA §3 wallet row; task 9.1
// import-lint will enforce).

export const LEDGER_REASONS = Object.freeze([
  'join',
  'daily',
  'referral',
  'referral_bonus',
  'admin_grant',
]);

const REASON_SET = new Set(LEDGER_REASONS);

/**
 * Shape of one append-only token_ledger insert. Never an update.
 *
 * @param {{ userId: number, amount: number, reason: string, giveawayId?: number|null }} row
 * @returns {{ table: 'tokenLedger', insert: object }}
 */
export function planLedgerInsert({ userId, amount, reason, giveawayId = null }) {
  if (!Number.isFinite(userId)) {
    throw new TypeError('ledger insert expects a finite userId');
  }
  if (!Number.isInteger(amount) || amount === 0) {
    throw new RangeError('ledger amount must be a non-zero integer');
  }
  if (!REASON_SET.has(reason)) {
    throw new RangeError(`unknown ledger reason: ${String(reason)}`);
  }
  return {
    table: 'tokenLedger',
    insert: {
      userId,
      giveawayId,
      reason,
      amount,
    },
  };
}

/**
 * SUM(amount) per user from an already-loaded list of ledger rows.
 * @param {Array<{ amount?: number }>} rows
 * @returns {number}
 */
export function sumLedger(rows) {
  if (!Array.isArray(rows)) {
    throw new TypeError('sumLedger expects an array of ledger rows');
  }
  let total = 0;
  for (const row of rows) {
    const amount = row && typeof row === 'object' ? row.amount : NaN;
    if (!Number.isInteger(amount)) {
      throw new TypeError('ledger row amount must be an integer');
    }
    total += amount;
  }
  return total;
}

/**
 * Nightly health-sweep predicate: kv display counter vs ledger SUM.
 * Drift of 0 is reconciled; any other integer is reported.
 *
 * @param {number} kvBalance tokbal:<uid>
 * @param {number} ledgerSum
 * @returns {{ reconciled: boolean, drift: number }}
 */
export function reconciliationPredicate(kvBalance, ledgerSum) {
  if (!Number.isInteger(kvBalance) || !Number.isInteger(ledgerSum)) {
    throw new TypeError('reconciliationPredicate expects integer balances');
  }
  const drift = kvBalance - ledgerSum;
  return { reconciled: drift === 0, drift };
}

/**
 * Insert via injected table. The table must expose insert-only (no update/
 * delete methods are called here).
 *
 * @param {{ insert: Function }} tokenLedger
 * @param {{ userId: number, amount: number, reason: string, giveawayId?: number|null }} row
 */
export async function appendLedger(tokenLedger, row) {
  if (
    tokenLedger === null ||
    typeof tokenLedger !== 'object' ||
    typeof tokenLedger.insert !== 'function'
  ) {
    throw new TypeError('tokenLedger.insert() is required');
  }
  const plan = planLedgerInsert(row);
  await tokenLedger.insert(plan.insert);
  return plan;
}

/** Source-scan helper for tests: this module never names update/delete APIs. */
export const APPEND_ONLY = true;
