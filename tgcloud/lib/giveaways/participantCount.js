// Live channel-post participant count debounce (session S3; spec §14.2; K-12).
// Pure: claim-then-edit, never read-modify-write.

import { LIMITS } from '../config.js';

/**
 * Join-button label with the live count the bot appends (feature §4.1 A.6a).
 * @param {string} base
 * @param {number} count
 */
export function joinButtonLabel(base, count) {
  const n = Number.isInteger(count) && count > 0 ? count : 0;
  const text = typeof base === 'string' ? base : '';
  return `${text} · ${n}`;
}

/**
 * Whether this join burst should edit the channel post now.
 * `claimed` is the result of cache.add(cntPostKey, 1, { ttl: debounceSec }).
 * @param {{ claimed: boolean, debounceSec?: number }} args
 */
export function shouldEditParticipantCount({ claimed, debounceSec } = {}) {
  const windowSec = Number.isInteger(debounceSec)
    ? debounceSec
    : LIMITS.PARTICIPANT_COUNT_DEBOUNCE_SEC;
  if (windowSec <= 0) return false;
  return claimed === true;
}

/**
 * A lost debounce claim must still schedule one trailing edit so the last
 * join in a burst is not dropped.
 */
export function planParticipantCountDebounce({ claimed, debounceSec } = {}) {
  const windowSec = Number.isInteger(debounceSec)
    ? debounceSec
    : LIMITS.PARTICIPANT_COUNT_DEBOUNCE_SEC;
  if (shouldEditParticipantCount({ claimed, debounceSec: windowSec })) {
    return { edit: true, reschedule: false, delaySec: 0 };
  }
  return { edit: false, reschedule: windowSec > 0, delaySec: windowSec > 0 ? windowSec : 0 };
}
