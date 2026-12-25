// tgcloud/lib/text/parse.js — pure wizard free-text parsers.
//
// Contract: spec §8.2 (wizard inputs: date phrases `30.09 18:00`,
// `tomorrow 18:00`, `in 3 days`; winners 1..1000; join-button text ≤40;
// /start payload ≤64 base64url; channel refs @username / t.me links / -100…
// ids / forwarded chat payloads), §6.1 (/start payloads), QA §3 row 1.
// Pure module: NO sdk imports, NO npm packages, safe to import in pure Node.
// Every rejection carries a localized i18n error KEY, never a user string.

import { LIMITS } from '../config.js';
import { localToUnix, MAX_TZ_OFFSET_MIN, MIN_TZ_OFFSET_MIN } from '../time/tz.js';
import { graphemeLength } from './truncate.js';

/** Localized error keys returned by the parsers (wired into catalogs in 1.4). */
export const PARSE_ERROR_KEYS = Object.freeze({
  winners: 'wiz.step4.errWinners',
  joinEmpty: 'wiz.step6.errJoinEmpty',
  joinTooLong: 'wiz.step6.errJoinTooLong',
  dateFormat: 'wiz.step7.errDateFormat',
  timeFormat: 'wiz.step7.errTimeFormat',
  datePast: 'wiz.step7.errPast',
  dateOverflow: 'wiz.step7.errOverflow',
  channelRef: 'wiz.step1.errRef',
});

const START_PARAM_MAX = 64;
const MAX_BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MAX_UNIX_SECONDS = 253402300799; // 9999-12-31T23:59:59Z
const MIN_LOCAL_YEAR = 1970;
const MAX_LOCAL_YEAR = 9999;

function normalizeDigits(input) {
  return input
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

function normalizePhrase(text) {
  if (typeof text !== 'string') return '';
  return normalizeDigits(text)
    .replace(/[\u200E\u200F\u061C]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ' ')
    .toLowerCase();
}

function failDate(errorKey) {
  return { unix: null, errorKey };
}

function isValidOffset(tzOffsetMin) {
  return (
    Number.isInteger(tzOffsetMin) &&
    tzOffsetMin >= MIN_TZ_OFFSET_MIN &&
    tzOffsetMin <= MAX_TZ_OFFSET_MIN
  );
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

function parseTimeToken(token) {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(token);
  if (!match) return { errorKey: PARSE_ERROR_KEYS.timeFormat };
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return { errorKey: PARSE_ERROR_KEYS.timeFormat };
  return { hour, minute, errorKey: null };
}

function localDateParts(nowUnix, tzOffsetMin) {
  const date = new Date((nowUnix + tzOffsetMin * 60) * 1000);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function nextLocalDay(parts) {
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  };
}

/**
 * Parse a results/scheduling date-time phrase in FA/EN/RU into UTC unix
 * seconds using the user's fixed offset. Supported grammars:
 *   - numeric DD.MM[.YYYY] HH:MM (`.` or `/` separators; time may follow
 *     optional `at`/`в`/`ساعت`; Persian/Arabic-Indic digits accepted);
 *     without a year the current local year is inferred and past dates are
 *     rejected (no implicit year rollover).
 *   - tomorrow HH:MM: en `tomorrow`, ru `завтра`, fa `فردا` (optional comma /
 *     `at`/`в`/`ساعت`).
 *   - in N days: en `in N days`, ru `через N день|дня|дней`, fa `N روز دیگر`
 *     / `در N روز`; N must be a positive integer.
 * Numeric dates are Gregorian in all three languages to match the feature
 * examples (`30.09 18:00`); FA display formatting uses the Persian calendar in
 * lib/time/tz.js per spec §13.
 *
 * @param {string} text
 * @param {'en'|'fa'|'ru'} lang
 * @param {number} tzOffsetMin stored offset minutes (east positive)
 * @param {number} nowUnix current time in unix SECONDS
 * @returns {{unix: number|null, errorKey: string|null}}
 */
export function parseDateTimePhrase(text, lang, tzOffsetMin, nowUnix) {
  if (!Number.isFinite(nowUnix) || !Number.isInteger(nowUnix) || nowUnix < 0) {
    return failDate(PARSE_ERROR_KEYS.dateFormat);
  }
  if (!isValidOffset(tzOffsetMin)) {
    return failDate(PARSE_ERROR_KEYS.dateOverflow);
  }
  const phrase = normalizePhrase(text);
  if (!phrase) return failDate(PARSE_ERROR_KEYS.dateFormat);

  // --- in N hours ----------------------------------------------------------
  let hoursToken = null;
  let hoursMatch = /^in ([+-]?\d+) hours?$/.exec(phrase);
  if (hoursMatch) {
    hoursToken = hoursMatch[1];
  } else {
    hoursMatch = /^через ([+-]?\d+) (?:час|часа|часов)$/u.exec(phrase);
    if (hoursMatch) {
      hoursToken = hoursMatch[1];
    } else {
      hoursMatch =
        /^([+-]?\d+) ساعت (?:دیگر|بعد)$/u.exec(phrase) ||
        /^(?:در|تا) ([+-]?\d+) ساعت(?:\s+دیگر)?$/u.exec(phrase);
      if (hoursMatch) hoursToken = hoursMatch[1];
    }
  }
  if (hoursToken !== null) {
    const hours = Number(hoursToken);
    if (!Number.isFinite(hours) || hours <= 0) return failDate(PARSE_ERROR_KEYS.datePast);
    if (!Number.isSafeInteger(hours)) return failDate(PARSE_ERROR_KEYS.dateOverflow);
    const delta = hours * 3600;
    if (!Number.isSafeInteger(delta)) return failDate(PARSE_ERROR_KEYS.dateOverflow);
    const unix = nowUnix + delta;
    if (!Number.isSafeInteger(unix) || unix > MAX_UNIX_SECONDS) {
      return failDate(PARSE_ERROR_KEYS.dateOverflow);
    }
    if (unix <= nowUnix) return failDate(PARSE_ERROR_KEYS.datePast);
    return { unix, errorKey: null };
  }

  // --- bare HH:MM (today, or tomorrow if that time already passed) ----------
  const bareTime = /^(?:(?:at|в|ساعت) )?(\d{1,2}:\d{1,2})$/u.exec(phrase);
  if (bareTime) {
    const time = parseTimeToken(bareTime[1]);
    if (time.errorKey) return failDate(time.errorKey);
    const today = localDateParts(nowUnix, tzOffsetMin);
    try {
      let unix = localToUnix(
        { year: today.year, month: today.month, day: today.day, hour: time.hour, minute: time.minute },
        tzOffsetMin,
      );
      if (unix <= nowUnix) {
        const next = nextLocalDay(today);
        unix = localToUnix(
          { year: next.year, month: next.month, day: next.day, hour: time.hour, minute: time.minute },
          tzOffsetMin,
        );
      }
      return { unix, errorKey: null };
    } catch {
      return failDate(PARSE_ERROR_KEYS.dateOverflow);
    }
  }

  // --- in N days -----------------------------------------------------------
  let daysToken = null;
  let inMatch = /^in ([+-]?\d+) days?$/.exec(phrase);
  if (inMatch) {
    daysToken = inMatch[1];
  } else {
    inMatch = /^через ([+-]?\d+) (?:день|дня|дней)$/u.exec(phrase);
    if (inMatch) {
      daysToken = inMatch[1];
    } else {
      inMatch =
        /^([+-]?\d+) روز (?:دیگر|بعد)$/u.exec(phrase) ||
        /^(?:در|تا) ([+-]?\d+) روز(?:\s+دیگر)?$/u.exec(phrase);
      if (inMatch) daysToken = inMatch[1];
    }
  }
  if (daysToken !== null) {
    const days = Number(daysToken);
    if (!Number.isFinite(days) || days <= 0) return failDate(PARSE_ERROR_KEYS.datePast);
    if (!Number.isSafeInteger(days)) return failDate(PARSE_ERROR_KEYS.dateOverflow);
    const delta = days * 86400;
    if (!Number.isSafeInteger(delta)) return failDate(PARSE_ERROR_KEYS.dateOverflow);
    const unix = nowUnix + delta;
    if (!Number.isSafeInteger(unix) || unix > MAX_UNIX_SECONDS) {
      return failDate(PARSE_ERROR_KEYS.dateOverflow);
    }
    if (unix <= nowUnix) return failDate(PARSE_ERROR_KEYS.datePast);
    return { unix, errorKey: null };
  }

  // --- tomorrow HH:MM ------------------------------------------------------
  const tomorrowMatch =
    /^(?:tomorrow|завтра|فردا) (?:(?:at|в|ساعت) )?(\d{1,2}:\d{1,2})$/u.exec(phrase);
  if (tomorrowMatch) {
    const time = parseTimeToken(tomorrowMatch[1]);
    if (time.errorKey) return failDate(time.errorKey);
    const target = nextLocalDay(localDateParts(nowUnix, tzOffsetMin));
    try {
      const unix = localToUnix(
        { year: target.year, month: target.month, day: target.day, hour: time.hour, minute: time.minute },
        tzOffsetMin,
      );
      return { unix, errorKey: null };
    } catch {
      return failDate(PARSE_ERROR_KEYS.dateOverflow);
    }
  }

  // --- DD.MM[.YYYY] HH:MM --------------------------------------------------
  const numericMatch =
    /^(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))? (?:(?:at|в|ساعت) )?(\d{1,2}:\d{1,2})$/u.exec(phrase);
  if (numericMatch) {
    const day = Number(numericMatch[1]);
    const month = Number(numericMatch[2]);
    const nowLocal = localDateParts(nowUnix, tzOffsetMin);
    const year = numericMatch[3] !== undefined ? Number(numericMatch[3]) : nowLocal.year;
    if (year < MIN_LOCAL_YEAR || year > MAX_LOCAL_YEAR) {
      return failDate(PARSE_ERROR_KEYS.dateOverflow);
    }
    if (month < 1 || month > 12) return failDate(PARSE_ERROR_KEYS.dateFormat);
    if (day < 1 || day > daysInMonth(year, month)) {
      return failDate(PARSE_ERROR_KEYS.dateFormat);
    }
    const time = parseTimeToken(numericMatch[4]);
    if (time.errorKey) return failDate(time.errorKey);
    // All fields were validated above, so localToUnix cannot throw here.
    const unix = localToUnix(
      { year, month, day, hour: time.hour, minute: time.minute },
      tzOffsetMin,
    );
    if (unix <= nowUnix) return failDate(PARSE_ERROR_KEYS.datePast);
    return { unix, errorKey: null };
  }

  return failDate(PARSE_ERROR_KEYS.dateFormat);
}

/**
 * Parse a typed winner count: integer 1..1000 only (LIMITS.WINNERS_MIN/MAX).
 * Rejects 0, 1001, 2.5, -3, abc, empty and extra tokens. Persian/Arabic digits
 * are normalized.
 *
 * @param {string} text
 * @returns {{value: number|null, errorKey: string|null}}
 */
export function parseWinnerCount(text) {
  if (typeof text !== 'string' && typeof text !== 'number') {
    return { value: null, errorKey: PARSE_ERROR_KEYS.winners };
  }
  const normalized = normalizeDigits(String(text).trim());
  if (!/^\d+$/.test(normalized)) {
    return { value: null, errorKey: PARSE_ERROR_KEYS.winners };
  }
  const value = Number(normalized);
  if (
    !Number.isSafeInteger(value) ||
    value < LIMITS.WINNERS_MIN ||
    value > LIMITS.WINNERS_MAX
  ) {
    return { value: null, errorKey: PARSE_ERROR_KEYS.winners };
  }
  return { value, errorKey: null };
}

/**
 * Validate the join-button text: trimmed, non-empty, and ≤40 user-perceived
 * characters (grapheme clusters — emoji count as one). Longer input is
 * rejected with an error key, never cut mid-emoji.
 *
 * @param {string} text
 * @returns {{value: string|null, errorKey: string|null}}
 */
export function parseJoinButtonText(text) {
  if (typeof text !== 'string') {
    return { value: null, errorKey: PARSE_ERROR_KEYS.joinEmpty };
  }
  const value = text.trim();
  if (value.length === 0) {
    return { value: null, errorKey: PARSE_ERROR_KEYS.joinEmpty };
  }
  if (graphemeLength(value) > LIMITS.JOIN_BTN_TEXT_MAX) {
    return { value: null, errorKey: PARSE_ERROR_KEYS.joinTooLong };
  }
  return { value, errorKey: null };
}

// --- /start payload base64url codec (pure JS, no Buffer/TextEncoder) --------

function utf8Encode(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      } else {
        code = 0xfffd; // lone high surrogate → U+FFFD
      }
    } else if (code >= 0xd800 && code <= 0xdfff) {
      code = 0xfffd; // lone low surrogate → U+FFFD
    }
    if (code <= 0x7f) {
      bytes.push(code);
    } else if (code <= 0x7ff) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code <= 0xffff) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
}

function utf8Decode(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
      continue;
    }
    if ((b0 & 0xe0) === 0xc0) {
      if (i + 1 >= bytes.length) return null;
      const b1 = bytes[i + 1];
      if ((b1 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x1f) << 6) | (b1 & 0x3f);
      if (cp < 0x80) return null;
      out += String.fromCharCode(cp);
      i += 1;
      continue;
    }
    if ((b0 & 0xf0) === 0xe0) {
      if (i + 2 >= bytes.length) return null;
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f);
      if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) return null;
      out += String.fromCharCode(cp);
      i += 2;
      continue;
    }
    if ((b0 & 0xf8) === 0xf0) {
      if (i + 3 >= bytes.length) return null;
      const b1 = bytes[i + 1];
      const b2 = bytes[i + 2];
      const b3 = bytes[i + 3];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) {
        return null;
      }
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      if (cp < 0x10000 || cp > 0x10ffff) return null;
      out += String.fromCodePoint(cp);
      i += 3;
      continue;
    }
    return null;
  }
  return out;
}

/**
 * Encode a /start payload string as unpadded base64url with the Telegram
 * 64-character budget check enforced. Throws TypeError for non-string/empty
 * input and RangeError when the encoded result exceeds 64 characters.
 *
 * @param {string} value
 * @returns {string} base64url (charset A-Z a-z 0-9 - _)
 */
export function startParamEncode(value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError('startParamEncode expects a non-empty string');
  }
  const bytes = utf8Encode(value);
  let encoded = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    encoded += MAX_BASE64URL_ALPHABET[b0 >> 2];
    encoded += MAX_BASE64URL_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) {
      encoded += MAX_BASE64URL_ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)];
    }
    if (i + 2 < bytes.length) {
      encoded += MAX_BASE64URL_ALPHABET[b2 & 0x3f];
    }
  }
  if (encoded.length > START_PARAM_MAX) {
    throw new RangeError(`start param exceeds the ${START_PARAM_MAX}-character budget`);
  }
  return encoded;
}

/**
 * Decode a base64url /start payload (e.g. ref_<code>, gw_<id>, addchannel,
 * addgroup encoded with startParamEncode). Returns the decoded UTF-8 string,
 * or null when the input is empty, over the 64-char budget, not valid
 * base64url, or not valid UTF-8.
 *
 * @param {string} param
 * @returns {string|null}
 */
export function startParamDecode(param) {
  if (typeof param !== 'string') return null;
  if (param.length === 0 || param.length > START_PARAM_MAX) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(param)) return null;
  if (param.length % 4 === 1) return null;

  const bytes = [];
  let value = 0;
  let bits = 0;
  for (let i = 0; i < param.length; i += 1) {
    const idx = MAX_BASE64URL_ALPHABET.indexOf(param[i]);
    if (idx < 0) return null;
    value = (value << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >> bits) & 0xff);
    }
  }
  if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) return null;
  const decoded = utf8Decode(bytes);
  return decoded === null ? null : decoded;
}

// --- channel reference parser ----------------------------------------------

function failRef() {
  return { kind: null, value: null, errorKey: PARSE_ERROR_KEYS.channelRef };
}

function parseForwardPayload(input) {
  let chat = null;
  if (input.forward_from_chat && typeof input.forward_from_chat === 'object') {
    chat = input.forward_from_chat;
  } else if (input.forwardFromChat && typeof input.forwardFromChat === 'object') {
    chat = input.forwardFromChat;
  } else if (input.forward_origin && typeof input.forward_origin === 'object') {
    if (input.forward_origin.chat && typeof input.forward_origin.chat === 'object') {
      chat = input.forward_origin.chat;
    } else if (input.forward_origin.sender_chat && typeof input.forward_origin.sender_chat === 'object') {
      chat = input.forward_origin.sender_chat;
    }
  } else if (input.id !== undefined || input.tgChatId !== undefined) {
    chat = input;
  } else if (input.chat && typeof input.chat === 'object') {
    chat = input.chat;
  }
  if (!chat) return failRef();

  const rawId = chat.id !== undefined ? chat.id : chat.tgChatId;
  let id;
  if (typeof rawId === 'number') {
    id = rawId;
  } else if (typeof rawId === 'string' && /^-?\d+$/.test(rawId.trim())) {
    id = Number(rawId.trim());
  } else {
    return failRef();
  }
  if (!Number.isSafeInteger(id) || id === 0) return failRef();

  const rawUsername =
    typeof chat.username === 'string' ? chat.username.trim().replace(/^@/, '') : '';
  const username =
    rawUsername && /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(rawUsername) ? rawUsername : null;
  const title = typeof chat.title === 'string' ? chat.title : null;
  const type = typeof chat.type === 'string' ? chat.type : null;
  return {
    kind: 'forward_payload',
    value: { tgChatId: id, username, title, type },
    errorKey: null,
  };
}

/**
 * Parse a channel/chat reference from wizard step 1 text (or a forwarded
 * chat/message object). Accepted forms:
 *   - `@username` → { kind: 'username', value: 'username' } (without @)
 *   - `t.me/…` / `telegram.me/…` links (public user/post, `c/<id>` private
 *     post links, `+hash` / `joinchat/hash` invite links) → { kind: 'link',
 *     value: 'https://t.me/…' normalized }
 *   - numeric `-100…` supergroup/channel id → { kind: 'tg_id', value: number }
 *   - forwarded message/chat payload object → { kind: 'forward_payload',
 *     value: { tgChatId, username, title, type } }
 *
 * @param {string|object} text
 * @returns {{kind: string|null, value: any, errorKey: string|null}}
 */
export function parseChannelRef(text) {
  if (text && typeof text === 'object') return parseForwardPayload(text);
  if (typeof text !== 'string') return failRef();
  const trimmed = text.trim();
  if (!trimmed) return failRef();

  if (/^-100\d+$/.test(trimmed)) {
    const value = Number(trimmed);
    if (Number.isSafeInteger(value)) {
      return { kind: 'tg_id', value, errorKey: null };
    }
    return failRef();
  }

  const usernameMatch = /^@([A-Za-z][A-Za-z0-9_]{0,31})$/.exec(trimmed);
  if (usernameMatch) {
    return { kind: 'username', value: usernameMatch[1], errorKey: null };
  }

  const linkMatch =
    /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/(.+)$/i.exec(trimmed);
  if (!linkMatch) return failRef();
  let rest = linkMatch[1].split(/[?#]/)[0];
  rest = rest.replace(/\/+$/, '');
  if (!rest) return failRef();
  const parts = rest.split('/');

  // Invite-hash forms: t.me/+hash and t.me/joinchat/hash
  if (parts.length === 1 && /^\+[A-Za-z0-9_-]{1,64}$/.test(parts[0])) {
    return { kind: 'link', value: `https://t.me/${parts[0]}`, errorKey: null };
  }
  if (
    parts.length === 2 &&
    parts[0] === 'joinchat' &&
    /^\+?[A-Za-z0-9_-]{1,64}$/.test(parts[1])
  ) {
    const hash = parts[1].replace(/^\+/, '');
    return { kind: 'link', value: `https://t.me/+${hash}`, errorKey: null };
  }
  // Private post links: t.me/c/<internalId>[/<messageId>]
  if (
    (parts.length === 2 || parts.length === 3) &&
    parts[0] === 'c' &&
    /^\d+$/.test(parts[1]) &&
    (parts.length === 2 || /^\d+$/.test(parts[2]))
  ) {
    return { kind: 'link', value: `https://t.me/${parts.join('/')}`, errorKey: null };
  }
  // Public channel links: t.me/<username>[/<messageId>]
  if (
    (parts.length === 1 || parts.length === 2) &&
    parts[0] !== 'joinchat' &&
    parts[0] !== 'c' &&
    /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(parts[0]) &&
    (parts.length === 1 || /^\d+$/.test(parts[1]))
  ) {
    return { kind: 'link', value: `https://t.me/${parts.join('/')}`, errorKey: null };
  }
  return failRef();
}
