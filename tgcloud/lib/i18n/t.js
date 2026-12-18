// tgcloud/lib/i18n/t.js — catalog lookup, interpolation, plurals and RTL
// helpers (spec §13; QA §10).
//
// Pure module: NO sdk imports, NO npm packages, safe to import in pure Node
// and in the Mini App bundle. `t(lang, key, params)` resolves flat
// dot-namespaced keys, interpolates `{placeholder}` tokens, and selects
// count strings through Intl.PluralRules (plural families are flat keys
// `base.one`, `base.few`, `base.many`, `base.other`). Missing keys throw when
// strict mode is active (unit-test runtime or explicit option) and return the
// key otherwise — the parity gate makes missing keys unreachable in shipping
// catalogs. Dates delegate to lib/time/tz.js (Intl, FA Persian calendar).

import en from './en.js';
import fa from './fa.js';
import ru from './ru.js';
import { unixToLocalFormat } from '../time/tz.js';

export const LANGS = Object.freeze(['en', 'fa', 'ru']);
export const RTL_LANGS = Object.freeze(['fa']);
export const PLURAL_CATEGORIES = Object.freeze(['zero', 'one', 'two', 'few', 'many', 'other']);

export const CATALOGS = Object.freeze({ en, fa, ru });

const LOCALES = Object.freeze({
  en: 'en-US',
  fa: 'fa-IR',
  ru: 'ru-RU',
});

function isNodeTestRuntime() {
  if (typeof process === 'undefined' || !Array.isArray(process.argv)) return false;
  return process.argv.some(
    (arg) =>
      typeof arg === 'string' &&
      (arg === '--test' ||
        arg.startsWith('--test-') ||
        /\.test\.(?:mjs|cjs|js)$/.test(arg) ||
        /(?:^|[\\/])tests[\\/]/.test(arg)),
  );
}

let strictMissingKeys = isNodeTestRuntime();

/** Enable/disable throwing on missing keys (tests enable; production keeps key). */
export function setStrictMissingKeys(enabled) {
  strictMissingKeys = Boolean(enabled);
}

export function isStrictMissingKeys() {
  return strictMissingKeys;
}

export function isSupportedLang(lang) {
  return typeof lang === 'string' && Object.prototype.hasOwnProperty.call(CATALOGS, lang);
}

export function resolveLang(lang) {
  return isSupportedLang(lang) ? lang : 'en';
}

export function getCatalog(lang) {
  return CATALOGS[resolveLang(lang)];
}

export function hasKey(lang, key) {
  return (
    typeof key === 'string' &&
    Object.prototype.hasOwnProperty.call(getCatalog(lang), key)
  );
}

/** True only for Farsi; en/ru remain LTR. Unknown languages fall back to en. */
export function isRtl(lang) {
  return RTL_LANGS.includes(resolveLang(lang));
}

export function dir(lang) {
  return isRtl(lang) ? 'rtl' : 'ltr';
}

/** `{ lang, dir }` attributes for a Mini App document/root element. */
export function rtlAttrs(lang) {
  const resolved = resolveLang(lang);
  return { lang: resolved, dir: dir(resolved) };
}

/**
 * Intl.PluralRules category for a count in the given language.
 * @param {'en'|'fa'|'ru'} lang
 * @param {number} n finite number
 * @returns {'zero'|'one'|'two'|'few'|'many'|'other'}
 */
export function pluralCategory(lang, n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    throw new TypeError('pluralCategory expects a finite number');
  }
  const resolved = resolveLang(lang);
  return new Intl.PluralRules(LOCALES[resolved]).select(n);
}

/**
 * Replace `{name}` tokens with params values; unknown placeholders remain.
 * @param {string} template
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export function interpolate(template, params = {}) {
  if (typeof template !== 'string') {
    throw new TypeError('interpolate expects a template string');
  }
  if (params === null || typeof params !== 'object' || Array.isArray(params)) {
    throw new TypeError('interpolate params must be an object');
  }
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

function resolveTemplate(catalog, lang, key, params) {
  if (
    params !== null &&
    typeof params === 'object' &&
    typeof params.n === 'number' &&
    Number.isFinite(params.n)
  ) {
    const category = pluralCategory(lang, params.n);
    const candidates = [`${key}.${category}`, `${key}.other`];
    for (const candidate of candidates) {
      if (Object.prototype.hasOwnProperty.call(catalog, candidate)) {
        return catalog[candidate];
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(catalog, key)) return catalog[key];
  return undefined;
}

/**
 * Translate a key into the user's language.
 *
 * @param {'en'|'fa'|'ru'} lang
 * @param {string} key flat dot-namespaced key
 * @param {Record<string, unknown>} [params] interpolation values; `n` also
 *   selects plural family variants (`{n}` in the template)
 * @param {{strict?: boolean}} [options]
 * @returns {string}
 */
export function t(lang, key, params = {}, options = {}) {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) {
    throw new TypeError('t params must be an object');
  }
  const strict =
    options && Object.prototype.hasOwnProperty.call(options, 'strict')
      ? Boolean(options.strict)
      : strictMissingKeys;
  if (typeof key !== 'string' || key.length === 0) {
    if (strict) throw new Error('[i18n] key must be a non-empty string');
    return String(key ?? '');
  }
  const resolved = resolveLang(lang);
  const template = resolveTemplate(CATALOGS[resolved], resolved, key, params);
  if (template === undefined) {
    if (strict) {
      throw new Error(`[i18n] missing key "${key}" for lang "${String(lang)}"`);
    }
    return key;
  }
  return interpolate(template, params);
}

/**
 * Format unix seconds in the user's locale and saved timezone offset.
 * Delegates to lib/time/tz.js (FA Persian calendar, RU 24-hour, EN default).
 * @param {number} unix unix seconds
 * @param {number} tzOffsetMin stored offset minutes (east positive)
 * @param {'en'|'fa'|'ru'} lang
 * @returns {string}
 */
export function formatDate(unix, tzOffsetMin, lang) {
  return unixToLocalFormat(unix, tzOffsetMin, resolveLang(lang));
}

export const formatDateTime = formatDate;

export default t;
