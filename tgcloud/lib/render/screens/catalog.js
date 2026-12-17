// tgcloud/lib/render/screens/catalog.js — the screen catalog framework
// (spec §7.1 R1; QA §3 L1 exit criteria; QA §10 render battery).
//
// Contract: every bot screen is a PURE function returning
// `{ blocks, replyMarkup, meta }` (R1). A screen cannot ship unless it is
// registered here with fixtures: the fixture-inventory test diffs the catalog
// against every `render*` export in this directory, and the catalog battery
// renders every fixture in en/fa/ru. Task 1.3 ships the registry + 0 screens;
// Phase 2+ register the actual screens.
//
// Framework guarantees:
//   - unique screen ids; a registration without fixtures is rejected;
//   - `validateScreen` enforces the screen-spec shape, the inside/outside
//     button separation (L12: no InlineKeyboardMarkup inside rich blocks and
//     no rich block in reply_markup), the §6.2 callback_data budget, and the
//     64 KB serialized payload guard (QA §3 screens row);
//   - `findUnregisteredRenderers` powers the fixture-inventory test.
//
// Pure module: NO sdk imports, NO npm packages, no Telegram calls.

import { assertCallbackData, utf8ByteLength } from '../buttons.js';

/** Rich-message payload guard from QA §3 (screens row). */
export const SCREEN_MAX_BYTES = 64 * 1024;

/** Languages every fixture is rendered in (QA §10). */
export const SCREEN_LANGS = Object.freeze(['en', 'fa', 'ru']);

const SCREEN_ID_RE = /^[A-Za-z][A-Za-z0-9_.-]*$/;

/** @type {Map<string, {id: string, render: Function, fixtures: Array<object>}>} */
const registry = new Map();

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireScreenId(id) {
  if (typeof id !== 'string' || !SCREEN_ID_RE.test(id)) {
    throw new TypeError(`invalid screen id: ${String(id)}`);
  }
  return id;
}

function requireFixtures(fixtures) {
  if (!Array.isArray(fixtures) || fixtures.length === 0) {
    throw new TypeError('a screen must register at least one fixture');
  }
  return fixtures.map((fixture, index) => {
    if (!isPlainObject(fixture)) {
      throw new TypeError(`fixture ${index} must be an object`);
    }
    if (typeof fixture.name !== 'string' || fixture.name.length === 0) {
      throw new TypeError(`fixture ${index} needs a non-empty name`);
    }
    if (!SCREEN_LANGS.includes(fixture.lang)) {
      throw new TypeError(`fixture ${index} lang must be one of ${SCREEN_LANGS.join(', ')}`);
    }
    return Object.freeze({ ...fixture });
  });
}

/**
 * Create a frozen catalog entry without registering it.
 * @param {{id: string, render: Function, fixtures: Array<object>}} definition
 */
export function defineScreen(definition) {
  if (!isPlainObject(definition)) {
    throw new TypeError('defineScreen expects an object');
  }
  const { id, render, fixtures } = definition;
  requireScreenId(id);
  if (typeof render !== 'function') {
    throw new TypeError(`screen ${id} render must be a function`);
  }
  return Object.freeze({ id, render, fixtures: Object.freeze(requireFixtures(fixtures)) });
}

/**
 * Register a screen. Duplicate ids are rejected (a screen id maps to exactly
 * one renderer).
 * @param {{id: string, render: Function, fixtures: Array<object>}} definition
 * @returns {object} the frozen entry
 */
export function registerScreen(definition) {
  const entry = defineScreen(definition);
  if (registry.has(entry.id)) {
    throw new RangeError(`screen already registered: ${entry.id}`);
  }
  registry.set(entry.id, entry);
  return entry;
}

/** Register many screens in order. */
export function registerScreens(definitions) {
  if (!Array.isArray(definitions)) {
    throw new TypeError('registerScreens expects an array');
  }
  return definitions.map((definition) => registerScreen(definition));
}

/** @returns {boolean} */
export function hasScreen(id) {
  return registry.has(id);
}

/**
 * Look up a registered screen.
 * @param {string} id
 * @returns {{id: string, render: Function, fixtures: Array<object>}}
 */
export function getScreen(id) {
  const entry = registry.get(id);
  if (!entry) throw new RangeError(`unknown screen: ${String(id)}`);
  return entry;
}

/** Registered screen ids in registration order. */
export function listScreenIds() {
  return [...registry.keys()];
}

/** Registered catalog entries in registration order. */
export function listScreens() {
  return [...registry.values()];
}

/**
 * Remove a screen (test cleanup / deliberate retirement). Returns whether it
 * existed.
 * @param {string} id
 * @returns {boolean}
 */
export function unregisterScreen(id) {
  return registry.delete(id);
}

/**
 * Names of exported functions starting with `render` in a screen module —
 * the generated list the fixture-inventory test diffs against the catalog.
 * @param {object} moduleNamespace
 * @returns {string[]}
 */
export function collectRenderExports(moduleNamespace) {
  if (!isPlainObject(moduleNamespace)) {
    throw new TypeError('collectRenderExports expects a module namespace object');
  }
  return Object.keys(moduleNamespace)
    .filter((name) => /^render[A-Z0-9_]/.test(name) && typeof moduleNamespace[name] === 'function')
    .sort();
}

/**
 * Find `render*` exports that are not registered in the catalog.
 * @param {Array<{file: string, exports: object}>} modules
 * @returns {Array<{file: string, name: string}>}
 */
export function findUnregisteredRenderers(modules) {
  if (!Array.isArray(modules)) {
    throw new TypeError('findUnregisteredRenderers expects an array of {file, exports}');
  }
  const missing = [];
  const registered = new Set(listScreens().map((entry) => entry.render));
  for (const module of modules) {
    if (!isPlainObject(module) || typeof module.file !== 'string' || !isPlainObject(module.exports)) {
      throw new TypeError('each module entry needs {file: string, exports: object}');
    }
    for (const name of collectRenderExports(module.exports)) {
      if (!registered.has(module.exports[name])) {
        missing.push({ file: module.file, name });
      }
    }
  }
  return missing;
}

/**
 * Throw when any `render*` export is missing from the catalog.
 * @param {Array<{file: string, exports: object}>} modules
 */
export function assertInventoryComplete(modules) {
  const missing = findUnregisteredRenderers(modules);
  if (missing.length > 0) {
    const list = missing.map((item) => `${item.file}#${item.name}`).join(', ');
    throw new Error(`unregistered screen renderer(s): ${list}`);
  }
}

function walk(value, visit, path = 'screen') {
  visit(value, path);
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, visit, `${path}[${index}]`));
    return;
  }
  if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      walk(child, visit, `${path}.${key}`);
    }
  }
}

/**
 * Serialized UTF-8 size of a screen spec (the 64 KB guard).
 * @param {object} screen
 * @returns {number}
 */
export function screenByteSize(screen) {
  return utf8ByteLength(JSON.stringify(screen));
}

/**
 * Validate a screen spec produced by a screen function. Throws TypeError /
 * RangeError on any violation; returns the screen unchanged otherwise.
 *
 * Checks (QA §3 screens row; L12; spec §6.2):
 *   - `{ blocks: array, replyMarkup, meta: object }` shape;
 *   - inside buttons live in blocks, outside keyboard in replyMarkup — never
 *     mixed, never `parse_mode`;
 *   - every callback_data matches the grammar and is ≤64 bytes;
 *   - serialized size ≤ SCREEN_MAX_BYTES.
 *
 * @param {object} screen
 * @param {{maxBytes?: number}} [options]
 * @returns {object}
 */
export function validateScreen(screen, options = {}) {
  if (!isPlainObject(screen)) {
    throw new TypeError('screen must be an object { blocks, replyMarkup, meta }');
  }
  if (!Array.isArray(screen.blocks)) {
    throw new TypeError('screen.blocks must be an array');
  }
  if (!isPlainObject(screen.meta)) {
    throw new TypeError('screen.meta must be an object');
  }
  if (screen.replyMarkup !== null && screen.replyMarkup !== undefined) {
    if (!isPlainObject(screen.replyMarkup) || !Array.isArray(screen.replyMarkup.inline_keyboard)) {
      throw new TypeError('screen.replyMarkup must be an InlineKeyboardMarkup or null');
    }
  }

  for (const block of screen.blocks) {
    if (!isPlainObject(block) || typeof block.type !== 'string') {
      throw new TypeError('every rich block must be an object with a type');
    }
    if (block.type === 'inline_keyboard') {
      throw new TypeError('outside-box InlineKeyboardMarkup must not be a rich block');
    }
    if (block.reply_markup !== undefined) {
      throw new TypeError('reply_markup must not be nested inside rich blocks');
    }
  }

  walk(screen, (value, path) => {
    if (!isPlainObject(value)) return;
    if (Object.prototype.hasOwnProperty.call(value, 'parse_mode')) {
      throw new TypeError(`parse_mode is forbidden (L12) at ${path}`);
    }
    if (value.type === 'inline_keyboard') {
      throw new TypeError(`outside-box keyboard found inside rich content at ${path}`);
    }
    if (Object.prototype.hasOwnProperty.call(value, 'callback_data')) {
      assertCallbackData(value.callback_data);
    }
  });

  const maxBytes = options.maxBytes ?? SCREEN_MAX_BYTES;
  const size = screenByteSize(screen);
  if (size > maxBytes) {
    throw new RangeError(`screen payload ${size} bytes exceeds ${maxBytes} bytes`);
  }

  return screen;
}

/** Alias used by the send layer and catalog battery. */
export const assertScreen = validateScreen;
