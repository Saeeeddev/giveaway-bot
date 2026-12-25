// tgcloud/lib/giveaways/validate.js — create/edit decision core (session S1;
// spec §8.2, QA §3 validate row). Pure Node: no sdk.

import { LIMITS, STYLES } from '../config.js';
import { graphemeLength } from '../text/truncate.js';
import { toUnixSeconds } from '../time/tz.js';

export const JOIN_BTN_STYLES = Object.freeze(Object.keys(STYLES));
export const RESULTS_IN_CHANNEL = Object.freeze([
  'separate_post',
  'reply_to_post',
  'edit_original',
]);
export const END_CONDITIONS = Object.freeze(['by_time', 'by_count']);
export const EDITABLE_STATUSES = Object.freeze(['scheduled', 'running']);

const STYLE_SET = new Set(JOIN_BTN_STYLES);
const RESULTS_SET = new Set(RESULTS_IN_CHANNEL);
const END_SET = new Set(END_CONDITIONS);

/** createdAt + 6 calendar months for a by_count fallback draw. */
export function fallbackAtFrom(createdAt) {
  if (!Number.isInteger(createdAt)) {
    throw new TypeError('fallbackAtFrom expects integer unix seconds');
  }
  const date = new Date(createdAt * 1000);
  date.setUTCMonth(date.getUTCMonth() + LIMITS.FALLBACK_DRAW_MONTHS);
  return Math.floor(date.getTime() / 1000);
}

function push(errors, field, errorKey) {
  errors.push({ field, errorKey });
}

function requiredChannelCount(input) {
  if (input == null) return 0;
  if (Array.isArray(input)) return input.length;
  if (Number.isInteger(input)) return input;
  return Infinity;
}

function validateShared(input, errors) {
  const nChannels = requiredChannelCount(input.requiredChannels);
  if (nChannels > LIMITS.MAX_REQUIRED_CHANNELS) {
    push(errors, 'requiredChannels', 'validate.requiredChannels');
  }

  const winners = input.winnerCount;
  if (
    !Number.isInteger(winners) ||
    winners < LIMITS.WINNERS_MIN ||
    winners > LIMITS.WINNERS_MAX
  ) {
    push(errors, 'winnerCount', 'validate.winnerCount');
  }

  const joinText = typeof input.joinBtnText === 'string' ? input.joinBtnText.trim() : '';
  if (joinText.length === 0) {
    push(errors, 'joinBtnText', 'validate.joinBtnEmpty');
  } else if (graphemeLength(joinText) > LIMITS.JOIN_BTN_TEXT_MAX) {
    push(errors, 'joinBtnText', 'validate.joinBtnTooLong');
  }

  if (!STYLE_SET.has(input.joinBtnStyle)) {
    push(errors, 'joinBtnStyle', 'validate.joinBtnStyle');
  }

  if (!RESULTS_SET.has(input.resultsInChannel)) {
    push(errors, 'resultsInChannel', 'validate.resultsInChannel');
  }

  if (!END_SET.has(input.endCondition)) {
    push(errors, 'endCondition', 'validate.endCondition');
  } else if (input.endCondition === 'by_count') {
    if (!Number.isInteger(input.targetCount) || input.targetCount <= 0) {
      push(errors, 'targetCount', 'validate.targetCount');
    }
    const createdAt = toUnixSeconds(input.createdAt);
    const fallbackAt = toUnixSeconds(input.fallbackAt);
    if (createdAt === null) {
      push(errors, 'fallbackAt', 'validate.fallbackAt');
    } else {
      const expected = fallbackAtFrom(createdAt);
      if (fallbackAt !== expected) {
        push(errors, 'fallbackAt', 'validate.fallbackAt');
      }
    }
  } else if (input.endCondition === 'by_time') {
    const start =
      toUnixSeconds(input.scheduledAt) ??
      toUnixSeconds(input.publishedAt) ??
      toUnixSeconds(input.nowUnix);
    const endAt = toUnixSeconds(input.endAt);
    if (endAt === null || start === null || !(endAt > start)) {
      push(errors, 'endAt', 'validate.endAt');
    }
  }
}

/**
 * Validate a create payload. Returns `{ ok, errors }`.
 * @param {object} input
 */
export function validateCreate(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { ok: false, errors: [{ field: 'input', errorKey: 'validate.input' }] };
  }
  validateShared(input, errors);
  return { ok: errors.length === 0, errors };
}

/**
 * Optimistic-lock edit rules (spec §8.5):
 * - no friendsOnly toggle while running
 * - scheduledAt editable only while scheduled
 * - endAt editable while scheduled/running
 * - version bump required: WHERE version = current
 *
 * @param {object} current giveaway row
 * @param {object} patch fields to change (must include `version`)
 */
export function validateEdit(current, patch) {
  const errors = [];
  if (!current || typeof current !== 'object' || !patch || typeof patch !== 'object') {
    return { ok: false, errors: [{ field: 'input', errorKey: 'validate.input' }] };
  }
  if (!EDITABLE_STATUSES.includes(current.status)) {
    return { ok: false, errors: [{ field: 'status', errorKey: 'validate.notEditable' }] };
  }
  if (!Number.isInteger(patch.version) || patch.version !== current.version) {
    push(errors, 'version', 'validate.version');
  }

  if (
    current.status === 'running' &&
    Object.prototype.hasOwnProperty.call(patch, 'friendsOnlyOn') &&
    patch.friendsOnlyOn !== current.friendsOnlyOn
  ) {
    push(errors, 'friendsOnlyOn', 'validate.friendsOnlyLocked');
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, 'scheduledAt') &&
    patch.scheduledAt !== current.scheduledAt &&
    current.status !== 'scheduled'
  ) {
    push(errors, 'scheduledAt', 'validate.scheduledAtLocked');
  }

  const merged = {
    requiredChannels: current.requiredChannels,
    winnerCount: current.winnerCount,
    joinBtnText: current.joinBtnText,
    joinBtnStyle: current.joinBtnStyle,
    resultsInChannel: current.resultsInChannel,
    endCondition: current.endCondition,
    targetCount: current.targetCount,
    fallbackAt: current.fallbackAt,
    createdAt: current.createdAt,
    scheduledAt: current.scheduledAt,
    publishedAt: current.publishedAt,
    endAt: current.endAt,
    nowUnix: patch.nowUnix,
    ...patch,
  };
  validateShared(merged, errors);

  const ok = errors.length === 0;
  return {
    ok,
    errors,
    update: ok
      ? {
          set: { ...patch, version: current.version + 1 },
          where: { id: current.id, version: current.version },
        }
      : null,
  };
}
