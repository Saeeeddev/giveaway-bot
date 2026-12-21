// tgcloud/lib/users/timezone.js — get/set `users.tzOffsetMin` plus the kv
// mirror `tz:<tgId>` (session S1; spec §5.4; §8.9). Pure Node: no sdk.
// Offset range is the same as lib/time/tz.js (user local minus UTC).

import { KEYS } from '../config.js';
import { MAX_TZ_OFFSET_MIN, MIN_TZ_OFFSET_MIN } from '../time/tz.js';

function requireTgId(tgId) {
  if (typeof tgId === 'number' && Number.isFinite(tgId)) return tgId;
  if (typeof tgId === 'string' && tgId.length > 0) return tgId;
  throw new TypeError('tgId must be a non-empty string or finite number');
}

/**
 * True iff the value is a persistable offset in minutes.
 * @param {unknown} tzOffsetMin
 * @returns {boolean}
 */
export function isValidTzOffsetMin(tzOffsetMin) {
  return (
    Number.isInteger(tzOffsetMin) &&
    tzOffsetMin >= MIN_TZ_OFFSET_MIN &&
    tzOffsetMin <= MAX_TZ_OFFSET_MIN
  );
}

/**
 * Pick the offset from kv mirror, then the user row. Missing → null.
 *
 * @param {{ kvGet?: unknown, dbOffset?: unknown }} sources
 * @returns {{ tzOffsetMin: number|null, source: 'kv'|'db'|'none' }}
 */
export function resolveTzSources({ kvGet, dbOffset } = {}) {
  if (isValidTzOffsetMin(kvGet)) return { tzOffsetMin: kvGet, source: 'kv' };
  if (isValidTzOffsetMin(dbOffset)) return { tzOffsetMin: dbOffset, source: 'db' };
  return { tzOffsetMin: null, source: 'none' };
}

/**
 * Read timezone: kv `tz:<tgId>` then `users.tzOffsetMin`.
 *
 * @param {{ kv: { get: Function }, loadUser: Function, tgId: string|number }} args
 */
export async function getTimezone({ kv, loadUser, tgId }) {
  const id = requireTgId(tgId);
  if (kv === null || typeof kv !== 'object' || typeof kv.get !== 'function') {
    throw new TypeError('timezone kv client is missing get()');
  }
  const mirrored = await kv.get(KEYS.tzKey(id));
  if (isValidTzOffsetMin(mirrored)) return { tzOffsetMin: mirrored, source: 'kv' };

  if (typeof loadUser !== 'function') {
    throw new TypeError('getTimezone expects loadUser()');
  }
  const user = await loadUser(id);
  const dbOffset = user && typeof user === 'object' ? user.tzOffsetMin : null;
  if (isValidTzOffsetMin(dbOffset)) return { tzOffsetMin: dbOffset, source: 'db' };
  return { tzOffsetMin: null, source: 'none' };
}

/**
 * Persist offset on the user row and mirror it in kv (no TTL — spec §5.4).
 *
 * @param {{ kv: { set: Function }, saveUserTz: Function, tgId: string|number, tzOffsetMin: number }} args
 */
export async function setTimezone({ kv, saveUserTz, tgId, tzOffsetMin }) {
  if (!isValidTzOffsetMin(tzOffsetMin)) {
    throw new RangeError(
      `tzOffsetMin must be an integer in [${MIN_TZ_OFFSET_MIN}, ${MAX_TZ_OFFSET_MIN}]`,
    );
  }
  const id = requireTgId(tgId);
  if (typeof saveUserTz !== 'function') {
    throw new TypeError('setTimezone expects saveUserTz()');
  }
  if (kv === null || typeof kv !== 'object' || typeof kv.set !== 'function') {
    throw new TypeError('timezone kv client is missing set()');
  }
  await saveUserTz(id, tzOffsetMin);
  await kv.set(KEYS.tzKey(id), tzOffsetMin);
  return tzOffsetMin;
}

/**
 * User-local calendar date `YYYY-MM-DD` from unix seconds + stored offset
 * (spec §8.8; §20 D12). Used as the daily-token claim date fragment.
 *
 * @param {number} nowUnix unix seconds
 * @param {number} tzOffsetMin
 * @returns {string}
 */
export function localCalendarDate(nowUnix, tzOffsetMin) {
  if (!Number.isInteger(nowUnix) || nowUnix < 0) {
    throw new TypeError('nowUnix must be a non-negative unix-seconds integer');
  }
  if (!isValidTzOffsetMin(tzOffsetMin)) {
    throw new RangeError(
      `tzOffsetMin must be an integer in [${MIN_TZ_OFFSET_MIN}, ${MAX_TZ_OFFSET_MIN}]`,
    );
  }
  const local = new Date((nowUnix + tzOffsetMin * 60) * 1000);
  const year = local.getUTCFullYear();
  const month = String(local.getUTCMonth() + 1).padStart(2, '0');
  const day = String(local.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
