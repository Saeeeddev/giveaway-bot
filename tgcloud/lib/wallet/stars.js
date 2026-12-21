// tgcloud/lib/wallet/stars.js — Phase-2 Stars wallet hooks (session S1;
// spec §18.2). Read-only balance + audit entry are real; spend/deposit
// throw NOT_IMPLEMENTED so games can call the same interface later.

export const NOT_IMPLEMENTED = 'NOT_IMPLEMENTED';

function notImplemented(method) {
  const error = new Error(NOT_IMPLEMENTED);
  error.code = NOT_IMPLEMENTED;
  error.method = method;
  throw error;
}

/**
 * Read-only Stars balance. Phase 1 surfaces `users.starsBalance` (default 0).
 * @param {{ starsBalance?: number }|null} user
 * @returns {number}
 */
export function getBalance(user) {
  if (!user || typeof user !== 'object') return 0;
  const value = user.starsBalance;
  return Number.isInteger(value) ? value : 0;
}

/**
 * Append-only Stars audit shape (no money movement in Phase 1). Callers
 * persist this wherever the Phase-2 ledger lands; the function itself is
 * side-effect free.
 *
 * @param {{ userId: number, amount: number, reason: string, at?: number }} entry
 */
export function addAuditEntry({ userId, amount, reason, at = null }) {
  if (!Number.isFinite(userId)) {
    throw new TypeError('addAuditEntry expects a finite userId');
  }
  if (!Number.isInteger(amount) || amount === 0) {
    throw new RangeError('addAuditEntry amount must be a non-zero integer');
  }
  if (typeof reason !== 'string' || reason.length === 0) {
    throw new TypeError('addAuditEntry expects a reason');
  }
  return {
    kind: 'stars_audit',
    userId,
    amount,
    reason,
    at,
  };
}

/** @returns {never} */
export function spend() {
  notImplemented('spend');
}

/** @returns {never} */
export function deposit() {
  notImplemented('deposit');
}
