// tgcloud/lib/render/buttons.js — the two button systems (spec §7.1; L12).
//
// Contract: spec §7.1 "lib/render/buttons.js — inside-box RichBlockButtons rows
// (1–8 per row, align: 'center') and outside-box InlineKeyboardMarkup rows;
// callback_data from the §6.2 grammar; styles from feature file colors
// (green/blue/red/default)." Feature §2 / Appendix D row 1.3: green=success,
// blue=primary, red=danger, default=omit the style field.
//
// Inside-box  = RichBlockButtons block inside the rich message (primary
//               actions, choices, presets, toggles).
// Outside-box = InlineKeyboardMarkup reply_markup below the bubble
//               (navigation, Back, Menu, deep links, Main Menu).
// The two are never mixed (L12); this module returns each shape separately.
//
// callback_data grammar (spec §6.2):
//   <area>:<action>[:<id>[:<arg>]]     e.g. menu:giveaways, gw:join:1024
// Areas: menu, gw, wiz, lang, adm, nav. Budget: 1–64 bytes.
//
// Pure module: NO sdk imports, NO npm packages, no Telegram calls. Labels are
// passed in already localized by the caller (t()); no user-facing copy lives
// here.

import { STYLES, emojiAlt, resolveEmojiId } from '../config.js';
import { text as textNode } from './markup.js';

/** Callback areas from the spec §6.2 grammar. */
export const CALLBACK_AREAS = Object.freeze(['menu', 'gw', 'wiz', 'lang', 'adm', 'nav']);

/** Hard Bot API callback_data budget (spec §6.2). */
export const CALLBACK_DATA_MAX_BYTES = 64;

/** Inside-box rows hold 1–8 buttons, matching Telegram RichBlockButtons. */
export const MAX_INSIDE_PER_ROW = 8;

/** Telegram's inline keyboard limit per row. */
export const MAX_OUTSIDE_PER_ROW = 8;

const ACTION_RE = /^[A-Za-z][A-Za-z0-9_]*$/;
const ID_RE = /^[A-Za-z0-9_-]+$/;
const ARG_RE = /^[A-Za-z0-9_.-]+$/;
const CALLBACK_RE =
  /^(menu|gw|wiz|lang|adm|nav):[A-Za-z][A-Za-z0-9_]*(?::[A-Za-z0-9_-]+(?::[A-Za-z0-9_.-]+)?)?$/;

const BUTTON_STYLE_VALUES = Object.freeze(['success', 'primary', 'danger']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * UTF-8 byte length of a string, counted without Buffer/TextEncoder so the
 * check runs in every V8 isolate and in pure Node.
 * @param {string} value
 * @returns {number}
 */
export function utf8ByteLength(value) {
  if (typeof value !== 'string') {
    throw new TypeError('utf8ByteLength expects a string');
  }
  let bytes = 0;
  for (const char of value) {
    const codePoint = char.codePointAt(0);
    if (codePoint <= 0x7f) bytes += 1;
    else if (codePoint <= 0x7ff) bytes += 2;
    else if (codePoint <= 0xffff) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

/**
 * Validate a pre-built callback_data string against the §6.2 grammar and the
 * 64-byte budget.
 * @param {string} data
 * @returns {string} the same string
 */
export function assertCallbackData(data) {
  if (typeof data !== 'string' || data.length === 0) {
    throw new TypeError('callback_data must be a non-empty string');
  }
  if (utf8ByteLength(data) > CALLBACK_DATA_MAX_BYTES) {
    throw new RangeError(`callback_data exceeds ${CALLBACK_DATA_MAX_BYTES} bytes`);
  }
  if (!CALLBACK_RE.test(data)) {
    throw new TypeError(`callback_data does not match <area>:<action>[:<id>[:<arg>]]: ${data}`);
  }
  return data;
}

/**
 * Pack callback_data per the §6.2 grammar, enforcing the 64-byte budget.
 * Throws RangeError/TypeError for unknown areas, malformed parts, an `arg`
 * without an `id`, or an over-budget result.
 *
 * @param {'menu'|'gw'|'wiz'|'lang'|'adm'|'nav'} area
 * @param {string} action
 * @param {string|number} [id]
 * @param {string|number} [arg]
 * @returns {string}
 */
export function pack(area, action, id, arg) {
  if (!CALLBACK_AREAS.includes(area)) {
    throw new RangeError(`unknown callback area: ${String(area)}`);
  }
  if (typeof action !== 'string' || !ACTION_RE.test(action)) {
    throw new TypeError(`invalid callback action: ${String(action)}`);
  }

  const hasId = id !== undefined && id !== null && id !== '';
  const hasArg = arg !== undefined && arg !== null && arg !== '';
  if (hasId && !ID_RE.test(String(id))) {
    throw new TypeError(`invalid callback id: ${String(id)}`);
  }
  if (hasArg) {
    if (!hasId) throw new TypeError('callback arg requires an id');
    if (!ARG_RE.test(String(arg))) {
      throw new TypeError(`invalid callback arg: ${String(arg)}`);
    }
  }

  const data = [area, action];
  if (hasId) data.push(String(id));
  if (hasArg) data.push(String(arg));
  return assertCallbackData(data.join(':'));
}

/**
 * Map a feature-file colour token (or a raw Bot API style) to a style value.
 * `default`/null/undefined → null, meaning "omit the style field entirely".
 *
 * @param {string|null|undefined} colour
 * @returns {'success'|'primary'|'danger'|null}
 */
export function styleValue(colour) {
  if (colour === undefined || colour === null || colour === 'default') return null;
  if (Object.prototype.hasOwnProperty.call(STYLES, colour)) {
    return STYLES[colour];
  }
  if (BUTTON_STYLE_VALUES.includes(colour)) {
    return colour;
  }
  throw new RangeError(`unknown button style: ${String(colour)}`);
}

function resolveEmoji(name, options) {
  if (!name) return null;
  return resolveEmojiId(name, options);
}

function buttonLabel(descriptor) {
  const label = descriptor.label ?? descriptor.text;
  if (typeof label !== 'string' || label.length === 0) {
    throw new TypeError('button label must be a non-empty string');
  }
  return label;
}

function normalizeButton(descriptor, { inside, ownerHasPremium, ids, policy }) {
  if (!isPlainObject(descriptor)) {
    throw new TypeError('button descriptor must be an object');
  }

  const label = buttonLabel(descriptor);
  const emojiId = resolveEmoji(descriptor.emoji, { ownerHasPremium, ids, policy });
  const style = styleValue(descriptor.style ?? descriptor.color);
  const data = descriptor.callbackData ?? descriptor.callback;
  const button = {};

  if (inside) {
    if (data === undefined || data === null || data === '') {
      throw new TypeError('inside-box buttons require callback_data');
    }
    button.callback_data = assertCallbackData(data);
    button.text = emojiId
      ? [
          { type: 'custom_emoji', custom_emoji_id: emojiId, alternative_text: emojiAlt(descriptor.emoji) },
          textNode(` ${label}`),
        ]
      : label;
    if (style) button.style = style;
  } else {
    const webApp = descriptor.webApp ?? descriptor.web_app;
    if (webApp !== undefined) {
      const url = typeof webApp === 'string' ? webApp : webApp && webApp.url;
      if (typeof url !== 'string' || url.length === 0) {
        throw new TypeError('outside-box web_app url must be a non-empty string');
      }
      button.web_app = { url };
    } else if (descriptor.url !== undefined) {
      if (typeof descriptor.url !== 'string' || descriptor.url.length === 0) {
        throw new TypeError('outside-box url must be a non-empty string');
      }
      button.url = descriptor.url;
    } else if (data !== undefined && data !== null && data !== '') {
      button.callback_data = assertCallbackData(data);
    } else {
      throw new TypeError('outside-box buttons require url, web_app, or callback_data');
    }
    button.text = label;
    if (style) button.style = style;
    if (emojiId) button.icon_custom_emoji_id = emojiId;
  }

  if (descriptor.disabled) {
    // Bot API 10.5 DisabledButton object — not a boolean (spec §7.2).
    button.disabled = {};
  }

  return button;
}

function normalizeRows(rows, { inside, maxPerRow, ownerHasPremium = true, ids, policy }) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new TypeError('button rows must be a non-empty array');
  }
  return rows.map((row) => {
    if (!Array.isArray(row) || row.length === 0) {
      throw new TypeError('each button row must be a non-empty array');
    }
    if (row.length > maxPerRow) {
      throw new RangeError(`a button row holds at most ${maxPerRow} buttons`);
    }
    return row.map((descriptor) =>
      normalizeButton(descriptor, { inside, ownerHasPremium, ids, policy }),
    );
  });
}

/**
 * Build the inside-box RichBlockButtons block. Buttons are rounded, live
 * inside the rich message, and align center. Max eight per row.
 *
 * @param {Array<Array<object>>} rows descriptors `{ label, callback, style?, color?, emoji?, disabled? }`
 * @param {{ownerHasPremium?: boolean, ids?: object, policy?: object}} [options]
 * @returns {{type: 'buttons', align: 'center', rows: Array<Array<object>>}}
 */
export function insideRows(rows, options = {}) {
  return {
    type: 'buttons',
    align: 'center',
    rows: normalizeRows(rows, {
      ...options,
      inside: true,
      maxPerRow: MAX_INSIDE_PER_ROW,
    }),
  };
}

/** Build one inside-box row as a RichBlockButtons block. */
export function insideButtonRow(buttons, options = {}) {
  return insideRows([buttons], options);
}

/** Alias matching the spec block name. */
export const buttonsBlock = insideRows;

/**
 * Build the outside-box InlineKeyboardMarkup (reply_markup) for navigation,
 * Back/Menu, deep links and the Main Menu. Never placed inside rich blocks.
 *
 * @param {Array<Array<object>>} rows descriptors `{ label, callback?|url?, style?, color?, emoji?, disabled? }`
 * @param {{ownerHasPremium?: boolean, ids?: object, policy?: object}} [options]
 * @returns {{inline_keyboard: Array<Array<object>>}}
 */
export function outsideRows(rows, options = {}) {
  return {
    inline_keyboard: normalizeRows(rows, {
      ...options,
      inside: false,
      maxPerRow: MAX_OUTSIDE_PER_ROW,
    }),
  };
}

/** Build one outside-box row as an InlineKeyboardMarkup. */
export function outsideButtonRow(buttons, options = {}) {
  return outsideRows([buttons], options);
}

/** Alias matching the Bot API reply_markup name. */
export const inlineKeyboard = outsideRows;
