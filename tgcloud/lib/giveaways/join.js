// Join / captcha / public payload (session S5; spec §8.6, §8.8, §12.3).
// Pure: no sdk.

import { KEYS, LIMITS } from '../config.js';
import { createRng, secureSeed } from '../security/draw.js';
import { allConditionsMet } from './entry.js';

export const JOIN_CODES = Object.freeze({
  NOT_ELIGIBLE: 'NOT_ELIGIBLE',
  ALREADY_JOINED: 'ALREADY_JOINED',
  GIVEAWAY_ENDED: 'GIVEAWAY_ENDED',
  CAPTCHA_LOCKED: 'CAPTCHA_LOCKED',
  DUPLICATE_ENTRY: 'DUPLICATE_ENTRY',
});

export function joinError(code, extra = {}) {
  const err = new Error(code);
  err.code = code;
  err.parameters = { code, ...extra };
  return err;
}

export function joinEligibility(giveaway, { alreadyJoined, conditions } = {}) {
  if (!giveaway || giveaway.status !== 'running') {
    return { ok: false, code: JOIN_CODES.GIVEAWAY_ENDED };
  }
  if (alreadyJoined) {
    return { ok: false, code: JOIN_CODES.ALREADY_JOINED };
  }
  const rows = conditions || [];
  const failed = rows.find((row) => row && row.met !== true);
  if (failed || !allConditionsMet(rows)) {
    return {
      ok: false,
      code: JOIN_CODES.NOT_ELIGIBLE,
      conditionKey: failed ? failed.key : null,
      reason: failed ? failed.detail : null,
    };
  }
  return { ok: true };
}

export function publicGiveaway(row) {
  if (!row || typeof row !== 'object') return null;
  const {
    ownerId: _ownerId,
    drawState: _drawState,
    owner: _owner,
    ...rest
  } = row;
  void _ownerId;
  void _drawState;
  void _owner;
  return rest;
}

export function taskChecklist(conditions) {
  return (conditions || []).map((row) => ({
    key: row.key,
    met: row.met === true,
    detail: row.detail,
    channelId: row.channelId ?? null,
    taskKey:
      row.key === 'subscription' && row.channelId != null ? `sub_${row.channelId}` : row.key,
    verify:
      row.key === 'captcha' ||
      row.key === 'subscription' ||
      row.key === 'channel_boosts',
  }));
}

export function captchaStoreKeys(giveawayId, userId) {
  const id = `${giveawayId}-${userId}`;
  return {
    attempts: KEYS.sentKey('captcha', id),
    lock: KEYS.sentKey('caplock', id),
    question: KEYS.sentKey('capq', id),
    done: KEYS.sentKey('task', `${id}-captcha`),
  };
}

/**
 * Fresh arithmetic challenge derived from a cryptographic seed (secureSeed()
 * by default). Deterministic for a given seed, but never derived from public
 * giveaway/user identifiers.
 */
export function newCaptchaChallenge(seed = secureSeed()) {
  let material = seed;
  if (typeof material === 'number') {
    if (!Number.isFinite(material)) throw new TypeError('captcha seed must be finite');
    material = String(material);
  }
  if (
    !(typeof material === 'string' && material.length > 0) &&
    !(material instanceof Uint8Array && material.length > 0)
  ) {
    throw new TypeError('newCaptchaChallenge expects a non-empty seed');
  }
  const rng = createRng(material);
  const a = rng.randBelow(8) + 1;
  const b = rng.randBelow(8) + 1;
  return { a, b, expected: a + b, prompt: `${a}+${b}` };
}

function captchaInteger(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

/**
 * Captcha attempt. The 6th try (attempts already at max) is locked (E-05).
 * Fails closed when the stored challenge is missing/expired or the answer is
 * not a valid integer.
 */
export function evaluateCaptcha({ expected, answer, attempts = 0, nowUnix }) {
  const max = LIMITS.CAPTCHA_MAX_ATTEMPTS;
  const n = Number.isInteger(attempts) && attempts > 0 ? attempts : 0;
  if (n >= max) {
    return {
      ok: false,
      code: JOIN_CODES.CAPTCHA_LOCKED,
      attempts: n,
      lockedUntil: nowUnix + LIMITS.CAPTCHA_COOLDOWN_SEC,
    };
  }
  const wanted = captchaInteger(expected);
  const given = captchaInteger(answer);
  if (wanted !== null && wanted > 0 && given !== null && given === wanted) {
    return { ok: true, met: true, attempts: 0 };
  }
  return { ok: false, met: false, attempts: n + 1 };
}

export function parseTaskKey(taskKey) {
  if (typeof taskKey !== 'string' || taskKey.length === 0) return { kind: null };
  if (taskKey === 'captcha') return { kind: 'captcha' };
  if (taskKey === 'channel_boosts') return { kind: 'boosts' };
  const sub = /^sub_(.+)$/.exec(taskKey);
  if (sub) return { kind: 'subscription', channelId: Number(sub[1]) || sub[1] };
  return { kind: taskKey };
}

export function countKey(giveawayId) {
  return KEYS.sentKey('pcnt', giveawayId);
}
