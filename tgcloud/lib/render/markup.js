// tgcloud/lib/render/markup.js — inline rich-text builders (spec §7.1).
//
// Contract: spec §7.1 "lib/render/markup.js — inline text: RichTextBold,
// RichTextItalic, RichTextCustomEmoji (tgiosicons), links, RichTextDateTime
// (dates rendered in user's locale/timezone — no string math)."
// R4/L13: custom emoji are emitted only while the owner has Premium and an id
// is configured; otherwise the per-field plain-text fallback is used.
//
// Pure module: NO sdk imports, NO npm packages, no Telegram calls. Labels and
// fallback copy arrive already localized from the caller (t()).
//
// Shape (documented contract):
//   { type: 'text', text }
//   { type: 'bold'|'italic', text }
//   { type: 'link', text, url }
//   { type: 'custom_emoji', custom_emoji_id, alternative_text }
//   { type: 'date_time', unix_time, text }

import { resolveEmojiId } from '../config.js';
import { unixToLocalFormat } from '../time/tz.js';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireString(value, name) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${name} must be a non-empty string`);
  }
  return value;
}

/**
 * Plain text node.
 * @param {string|number} value
 * @returns {{type: 'text', text: string}}
 */
export function text(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new TypeError('text value must be a string or number');
  }
  return { type: 'text', text: String(value) };
}

/**
 * Bold inline text (RichTextBold).
 * @param {string|number} value
 * @returns {{type: 'bold', text: string}}
 */
export function bold(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new TypeError('bold value must be a string or number');
  }
  return { type: 'bold', text: String(value) };
}

/**
 * Italic inline text (RichTextItalic).
 * @param {string|number} value
 * @returns {{type: 'italic', text: string}}
 */
export function italic(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new TypeError('italic value must be a string or number');
  }
  return { type: 'italic', text: String(value) };
}

/**
 * Link inline text (spec §8.11 News/Support; feature §3 rows 6).
 * @param {string} label already-localized link label
 * @param {string} url http(s) or tg:// target
 * @returns {{type: 'link', text: string, url: string}}
 */
export function link(label, url) {
  requireString(label, 'link label');
  requireString(url, 'link url');
  if (!/^(?:https?|tg):\/\/\S+$/i.test(url)) {
    throw new TypeError('link url must use http(s):// or tg://');
  }
  return { type: 'link', text: label, url };
}

/**
 * Custom emoji from the tgiosicons pack, with the L13/R4 degrade path. When
 * the owner lacks Premium, the name is unknown, or the id is still a
 * placeholder, a plain text node with `fallbackText` is returned instead.
 *
 * @param {string} name key in config.EMOJI
 * @param {string} fallbackText already-localized plain-text fallback
 * @param {{ownerHasPremium?: boolean, ids?: object, policy?: object}} [options]
 * @returns {{type: 'custom_emoji', custom_emoji_id: string, alternative_text: string}|{type: 'text', text: string}}
 */
export function customEmoji(name, fallbackText, options = {}) {
  requireString(fallbackText, 'customEmoji fallbackText');
  const id = resolveEmojiId(name, options);
  if (!id) return text(fallbackText);
  return {
    type: 'custom_emoji',
    custom_emoji_id: id,
    alternative_text: fallbackText,
  };
}

/**
 * Locale-aware date/time rich text (RichTextDateTime). Formatting is delegated
 * to lib/time/tz.js (Intl; FA Persian calendar, RU 24h, EN locale default) —
 * no string math here. The formatted string is included so screens can be
 * asserted without a Telegram client.
 *
 * @param {number} unix unix SECONDS
 * @param {number} tzOffsetMin stored user offset (east positive)
 * @param {'en'|'fa'|'ru'} lang
 * @returns {{type: 'date_time', unix_time: number, text: string}}
 */
export function dateTime(unix, tzOffsetMin, lang) {
  return {
    type: 'date_time',
    unix_time: Math.floor(unix),
    text: unixToLocalFormat(unix, tzOffsetMin, lang),
  };
}

/**
 * Compose rich-text parts, flattening arrays and dropping null/undefined.
 * Strings/numbers become text nodes; existing rich-text objects pass through.
 *
 * @param {...(string|number|object|Array|null|undefined)} values
 * @returns {Array<object>}
 */
export function parts(...values) {
  const out = [];
  for (const value of values) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value)) {
      out.push(...parts(...value));
      continue;
    }
    if (isPlainObject(value)) {
      out.push(value);
      continue;
    }
    if (typeof value === 'string' || typeof value === 'number') {
      out.push(text(value));
      continue;
    }
    throw new TypeError('rich text parts must be strings, numbers, objects or arrays');
  }
  return out;
}
