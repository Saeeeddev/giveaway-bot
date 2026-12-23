// tgcloud/lib/time/tz.js — pure timezone math and Intl-based local formatting.
//
// Contract: spec §6.3 (timezone capture from the "14:30" answer), §8.2 step 5
// (scheduling stores UTC unix seconds computed from user-local wall time),
// §13 (Intl date formatting: FA Persian calendar, RU 24h, EN locale default),
// QA §3 row 2. Pure module: NO sdk imports, NO npm packages, safe in pure Node.
//
// DST note (spec §8.2 step 5 / QA §3 row 2 "spec §20 D-note"): the user's
// offset is captured once and persisted as `users.tzOffsetMin`; every
// conversion below applies that stored offset as-is (fixed offset) and never
// consults a timezone database or recomputes DST transitions.

export const MIN_TZ_OFFSET_MIN = -12 * 60; // UTC-12:00
export const MAX_TZ_OFFSET_MIN = 14 * 60; // UTC+14:00
const MINUTES_PER_DAY = 24 * 60;

const LOCALES = Object.freeze({
  en: 'en-US',
  fa: 'fa-IR', // default calendar is Persian (fa-IR-u-ca-persian equivalent)
  ru: 'ru-RU',
});

function normalizeDigits(input) {
  return input
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

function extractUtcHourMinute(nowUtc) {
  if (nowUtc instanceof Date) {
    if (Number.isNaN(nowUtc.getTime())) return null;
    return { hour: nowUtc.getUTCHours(), minute: nowUtc.getUTCMinutes() };
  }
  if (typeof nowUtc === 'number' && Number.isFinite(nowUtc)) {
    // Project timestamps are unix SECONDS; accept unix milliseconds too
    // (Date.UTC(...) style values are ~1e12, seconds ~1e9).
    const seconds = Math.abs(nowUtc) < 1e11 ? Math.floor(nowUtc) : Math.floor(nowUtc / 1000);
    const date = new Date(seconds * 1000);
    if (Number.isNaN(date.getTime())) return null;
    return { hour: date.getUTCHours(), minute: date.getUTCMinutes() };
  }
  return null;
}

/**
 * Derive the user's UTC offset in minutes from their local wall-clock answer
 * "HH:MM" and the real UTC time at that moment (spec §6.3).
 *
 * Direction: east of UTC is positive (India = +330, Iran = +210) so that
 * `local = utc + offset` for formatting and `utc = local - offset` for
 * scheduling (`localToUnix`). Spec §6.3: user local minus UTC, wrapped into
 * [-720, +840]. Example: UTC 11:00 / user 14:30 → +210. Midnight wrap:
 * UTC 23:30 / user 03:00 → +210, not −1230.
 *
 * @param {string} answerHHMM user's local time, "14:30"
 * @param {Date|number} nowUtc real UTC snapshot (Date, unix seconds, or ms)
 * @returns {number|null} offset minutes, or null for malformed input
 */
export function tzOffsetFromClockAnswer(answerHHMM, nowUtc) {
  if (typeof answerHHMM !== 'string') return null;
  const normalized = normalizeDigits(answerHHMM.trim());
  const match = /^(\d{1,2}):(\d{2})$/.exec(normalized);
  if (!match) return null;
  const userHour = Number(match[1]);
  const userMinute = Number(match[2]);
  if (userHour > 23 || userMinute > 59) return null;

  const utc = extractUtcHourMinute(nowUtc);
  if (!utc) return null;

  let offset = userHour * 60 + userMinute - (utc.hour * 60 + utc.minute);
  if (offset > MAX_TZ_OFFSET_MIN) offset -= MINUTES_PER_DAY;
  else if (offset < MIN_TZ_OFFSET_MIN) offset += MINUTES_PER_DAY;
  return offset;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

function isValidOffset(tzOffsetMin) {
  return (
    Number.isInteger(tzOffsetMin) &&
    tzOffsetMin >= MIN_TZ_OFFSET_MIN &&
    tzOffsetMin <= MAX_TZ_OFFSET_MIN
  );
}

function assertOffset(tzOffsetMin) {
  if (!isValidOffset(tzOffsetMin)) {
    throw new RangeError(`tzOffsetMin must be an integer in [${MIN_TZ_OFFSET_MIN}, ${MAX_TZ_OFFSET_MIN}]`);
  }
}

/**
 * Convert a wall-clock local date/time spec to UTC unix SECONDS using the
 * user's stored fixed offset (local = utc + offset → utc = local - offset).
 * Throws RangeError for invalid calendar fields, year outside 100..9999, or an
 * offset outside [-720, +840] minutes.
 *
 * @param {{year:number, month:number, day:number, hour?:number, minute?:number, second?:number}} localSpec
 * @param {number} tzOffsetMin
 * @returns {number} unix seconds (integer)
 */
export function localToUnix(localSpec, tzOffsetMin) {
  if (!localSpec || typeof localSpec !== 'object') {
    throw new TypeError('localToUnix expects a local date/time spec object');
  }
  assertOffset(tzOffsetMin);

  const { year, month, day } = localSpec;
  const hour = localSpec.hour ?? 0;
  const minute = localSpec.minute ?? 0;
  const second = localSpec.second ?? 0;

  if (!Number.isInteger(year) || year < 100 || year > 9999) {
    throw new RangeError('localToUnix: year must be an integer in [100, 9999]');
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError('localToUnix: month must be an integer in [1, 12]');
  }
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(year, month)) {
    throw new RangeError('localToUnix: day is out of range for the month');
  }
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError('localToUnix: hour must be an integer in [0, 23]');
  }
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new RangeError('localToUnix: minute must be an integer in [0, 59]');
  }
  if (!Number.isInteger(second) || second < 0 || second > 59) {
    throw new RangeError('localToUnix: second must be an integer in [0, 59]');
  }

  const utcSeconds = Math.floor(Date.UTC(year, month - 1, day, hour, minute, second) / 1000);
  return utcSeconds - tzOffsetMin * 60;
}

/**
 * Format unix seconds as the user's local wall-clock date/time via Intl,
 * applying the stored offset as-is (no DST recomputation — see file header).
 * FA uses the Persian calendar (fa-IR default), RU formats 24-hour, EN uses
 * the locale default (en-US, 12-hour). Unknown languages fall back to EN.
 *
 * @param {number} unix unix seconds
 * @param {number} tzOffsetMin stored offset minutes (east positive)
 * @param {'en'|'fa'|'ru'} lang
 * @returns {string} localized date/time string
 */
export function unixToLocalFormat(unix, tzOffsetMin, lang) {
  if (typeof unix !== 'number' || !Number.isFinite(unix)) {
    throw new TypeError('unixToLocalFormat expects a finite unix timestamp in seconds');
  }
  assertOffset(tzOffsetMin);
  const locale = LOCALES[lang] || LOCALES.en;
  const localDate = new Date((Math.floor(unix) + tzOffsetMin * 60) * 1000);
  if (Number.isNaN(localDate.getTime())) {
    throw new RangeError('unixToLocalFormat: timestamp is out of range');
  }
  const options = {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  };
  if (locale === LOCALES.ru) options.hourCycle = 'h23';
  return new Intl.DateTimeFormat(locale, options).format(localDate);
}

/**
 * Normalize a timestamp returned by sdk/db (`mode: 'timestamp'` returns a Date)
 * or a unix-seconds integer into unix SECONDS, or null when missing/invalid.
 *
 * @param {unknown} value
 * @returns {number|null}
 */
export function toUnixSeconds(value) {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number.isInteger(value) ? value : Math.floor(value);
  }
  return null;
}
