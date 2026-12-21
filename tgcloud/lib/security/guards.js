// tgcloud/lib/security/guards.js — pure security decision helpers (task 1.6;
// spec §6.1, §11.1/§11.2, §15.2, §16; QA §7.4).
//
// Pure Node/V8: imports only constant templates from ../config.js. All
// kv/cache side effects live in guardsStore.js (injected clients) so these
// decisions stay unit-testable without the platform SDK.

import { KEYS, TTL } from '../config.js';

/** Flood limits per guard window (spec §6.1: > 20 commands / 60 s, > 20 callback taps / 10 s). */
export const FLOOD_LIMITS = Object.freeze({
  cmd: 20,
  cb: 20,
});

/** Flood window TTLs in seconds (spec §5.4: cmd 60 s, cb 10 s). */
export const FLOOD_WINDOWS_SEC = Object.freeze({
  cmd: TTL.floodCmdKey,
  cb: TTL.floodCbKey,
});

/** Default threshold when floodCheck is called without an explicit limit. */
export const DEFAULT_FLOOD_LIMIT = FLOOD_LIMITS.cmd;

/** Roles recognized by the §11.2 admin matrix; non-admin is no role at all. */
export const ADMIN_ROLES = Object.freeze([
  'super',
  'operator',
  'support',
  'non-admin',
]);

/** Every admin action covered by QA §7.4's authorization battery. */
export const ADMIN_ACTIONS = Object.freeze([
  'broadcast.start',
  'broadcast.cancel',
  'giveaway.forceDraw',
  'giveaway.forceCancel',
  'user.block',
  'user.unblock',
  'admins.add',
  'admins.remove',
  'audit.read',
]);

function buildRoleRow(allowed) {
  const row = {};
  for (const action of ADMIN_ACTIONS) {
    row[action] = allowed.includes(action);
  }
  return Object.freeze(row);
}

/**
 * Role matrix derived from spec §11.1/§11.2:
 * - super: every admin action;
 * - operator: operational actions (broadcasts, force-draw/cancel, user
 *   block/unblock, audit read) but no admin management;
 * - support: read-only (audit.read only);
 * - non-admin: nothing.
 */
export const ADMIN_ROLE_MATRIX = Object.freeze({
  super: buildRoleRow(ADMIN_ACTIONS),
  operator: buildRoleRow(
    ADMIN_ACTIONS.filter((action) => !action.startsWith('admins.')),
  ),
  support: buildRoleRow(['audit.read']),
  'non-admin': buildRoleRow([]),
});

function normalizeActorId(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

/**
 * Pure flood decision. `counters` may be the incremented counter number or an
 * object `{ count, limit? }`; `limit` overrides the object/default threshold.
 * A count equal to the limit is allowed; only `count > limit` trips the guard
 * (spec §6.1: > 20 commands / 60 s, > 20 callback taps / 10 s).
 *
 * @param {number | { count: number, limit?: number }} counters
 * @param {number} [limit]
 * @returns {{ allowed: boolean, blocked: boolean, count: number, limit: number, remaining: number }}
 */
export function floodCheck(counters, limit) {
  let count;
  let effectiveLimit = limit;
  if (typeof counters === 'number') {
    count = counters;
  } else if (counters !== null && typeof counters === 'object') {
    count = counters.count;
    if (effectiveLimit === undefined) effectiveLimit = counters.limit;
  }
  if (effectiveLimit === undefined) effectiveLimit = DEFAULT_FLOOD_LIMIT;
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) {
    throw new TypeError('floodCheck: counters must provide a non-negative number');
  }
  if (!Number.isInteger(effectiveLimit) || effectiveLimit < 0) {
    throw new RangeError('floodCheck: limit must be a non-negative integer');
  }
  const allowed = count <= effectiveLimit;
  return {
    allowed,
    blocked: !allowed,
    count,
    limit: effectiveLimit,
    remaining: allowed ? effectiveLimit - count : 0,
  };
}

/**
 * Role gate for admin actions per spec §11.2 / QA §7.4. Unknown roles,
 * unknown actions and missing values fail closed (deny).
 *
 * @param {string} role 'super' | 'operator' | 'support' | 'non-admin'
 * @param {string} action one of ADMIN_ACTIONS
 * @returns {boolean}
 */
export function adminGate(role, action) {
  if (typeof role !== 'string' || typeof action !== 'string') return false;
  if (!Object.prototype.hasOwnProperty.call(ADMIN_ROLE_MATRIX, role)) {
    return false;
  }
  const row = ADMIN_ROLE_MATRIX[role];
  return (
    Object.prototype.hasOwnProperty.call(row, action) && row[action] === true
  );
}

/**
 * Ownership authorization for user-owned entities (spec §16: callback data is
 * never trusted as authorization). Numeric and numeric-string ids match.
 *
 * @param {number | string | null | undefined} ownerId
 * @param {number | string | null | undefined} actorId
 * @returns {boolean}
 */
export function ownershipCheck(ownerId, actorId) {
  const owner = normalizeActorId(ownerId);
  const actor = normalizeActorId(actorId);
  return owner !== null && actor !== null && owner === actor;
}

function keyPart(value, name) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError(`${name} must be a finite number`);
    }
    return String(value);
  }
  if (typeof value === 'string') {
    if (value.length === 0) {
      throw new TypeError(`${name} must be a non-empty string`);
    }
    return value;
  }
  throw new TypeError(`${name} must be a non-empty string or finite number`);
}

function datePart(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError('localDate must be YYYY-MM-DD');
  }
  return value;
}

/** Generic idempotent send claim key: `sent:<job>:<id>` (L2, §15.2). */
export function sentClaimKey(job, id) {
  return KEYS.sentKey(keyPart(job, 'job'), keyPart(id, 'id'));
}

/** Publish idempotency claim: `sent:publish:<giveawayId>`. */
export function publishClaimKey(giveawayId) {
  return KEYS.sentKey('publish', keyPart(giveawayId, 'giveawayId'));
}

/** Results-publication idempotency claim: `sent:results:<giveawayId>`. */
export function resultsClaimKey(giveawayId) {
  return KEYS.sentKey('results', keyPart(giveawayId, 'giveawayId'));
}

/** Per-user broadcast send claim: `sent:broadcast:<jobId>:<userId>`. */
export function broadcastUserClaimKey(jobId, userId) {
  return KEYS.sentKey(
    `broadcast:${keyPart(jobId, 'jobId')}`,
    keyPart(userId, 'userId'),
  );
}

/** Draw lock claim key: `lock:draw:<giveawayId>` (§5.4, §9.1). */
export function drawLockKey(giveawayId) {
  return KEYS.lockDrawKey(keyPart(giveawayId, 'giveawayId'));
}

/** Join lock claim key: `lock:join:<giveawayId>:<userId>` (§5.4). */
export function joinLockKey(giveawayId, userId) {
  return KEYS.lockJoinKey(
    keyPart(giveawayId, 'giveawayId'),
    keyPart(userId, 'userId'),
  );
}

/** Broadcast job lock key: `lock:broadcast:<jobId>` (§5.4, §10.1). */
export function broadcastLockKey(jobId) {
  return KEYS.lockBroadcastKey(keyPart(jobId, 'jobId'));
}

/** Daily-token claim key: `daily:<gid>:<uid>:<YYYY-MM-DD>` (§5.4, D12). */
export function dailyClaimKey(giveawayId, userId, localDate) {
  return KEYS.dailyKey(
    keyPart(giveawayId, 'giveawayId'),
    keyPart(userId, 'userId'),
    datePart(localDate),
  );
}

/** Referral-attribution once-ever claim: `reft:<invitedTgId>` (§8.8, H-03). */
export function referralClaimKey(invitedTgId) {
  return KEYS.reftKey(keyPart(invitedTgId, 'invitedTgId'));
}

/** Frozen registry of every idempotency claim key derivation. */
export const IDEMPOTENCY_KEY_DERIVATIONS = Object.freeze({
  sentClaimKey,
  publishClaimKey,
  resultsClaimKey,
  broadcastUserClaimKey,
  drawLockKey,
  joinLockKey,
  broadcastLockKey,
  dailyClaimKey,
  referralClaimKey,
});
