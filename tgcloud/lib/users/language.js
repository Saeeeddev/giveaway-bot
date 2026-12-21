// tgcloud/lib/users/language.js — language resolve/write (session S1; spec
// §8.12 / §15.4). Pure Node: no sdk imports. Store clients are injected.
//
// Read priority: cache `lang:<tgId>` → users.lang → from.language_code
// mapped to fa/en/ru (else en). Write: users.lang + cache set (invalidates
// the fast path on switch).

import { KEYS } from '../config.js';

export const SUPPORTED_LANGS = Object.freeze(['en', 'fa', 'ru']);
const SUPPORTED = new Set(SUPPORTED_LANGS);

/**
 * Map a Telegram `language_code` (e.g. `fa`, `en-US`, `ru_RU`) onto the
 * three catalogs. Unknown / missing → `en`.
 *
 * @param {unknown} code
 * @returns {'en'|'fa'|'ru'}
 */
export function mapLanguageCode(code) {
  if (typeof code !== 'string' || code.trim().length === 0) return 'en';
  const base = code.trim().toLowerCase().replace(/_/g, '-').split('-')[0];
  return SUPPORTED.has(base) ? base : 'en';
}

/**
 * True iff `lang` is one of the three catalogs.
 * @param {unknown} lang
 * @returns {boolean}
 */
export function isSupportedLang(lang) {
  return typeof lang === 'string' && SUPPORTED.has(lang);
}

/**
 * Resolve the user's language without mutating stores.
 *
 * @param {{ cacheGet?: unknown, dbLang?: unknown, languageCode?: unknown }} sources
 * @returns {{ lang: 'en'|'fa'|'ru', source: 'cache'|'db'|'from'|'default' }}
 */
export function resolveLangSources({ cacheGet, dbLang, languageCode } = {}) {
  if (isSupportedLang(cacheGet)) return { lang: cacheGet, source: 'cache' };
  if (isSupportedLang(dbLang)) return { lang: dbLang, source: 'db' };
  if (typeof languageCode === 'string' && languageCode.trim().length > 0) {
    return { lang: mapLanguageCode(languageCode), source: 'from' };
  }
  return { lang: 'en', source: 'default' };
}

function requireTgId(tgId) {
  if (typeof tgId === 'number' && Number.isFinite(tgId)) return tgId;
  if (typeof tgId === 'string' && tgId.length > 0) return tgId;
  throw new TypeError('tgId must be a non-empty string or finite number');
}

function requireCache(cache) {
  if (cache === null || typeof cache !== 'object' || typeof cache.get !== 'function') {
    throw new TypeError('language cache client is missing get()');
  }
  return cache;
}

/**
 * Read language with the cache → db → from.language_code chain.
 * `loadUser(tgId)` is injected and must return `{ lang }` or null.
 *
 * @param {{ cache: { get: Function }, loadUser: Function, from?: { language_code?: string }, tgId: string|number }} args
 */
export async function resolveLang({ cache, loadUser, from, tgId }) {
  const id = requireTgId(tgId);
  const cacheClient = requireCache(cache);
  const cached = await cacheClient.get(KEYS.langKey(id));
  if (isSupportedLang(cached)) return { lang: cached, source: 'cache' };

  if (typeof loadUser !== 'function') {
    throw new TypeError('resolveLang expects loadUser()');
  }
  const user = await loadUser(id);
  if (user && isSupportedLang(user.lang)) return { lang: user.lang, source: 'db' };

  const code = from && typeof from === 'object' ? from.language_code : undefined;
  if (typeof code === 'string' && code.trim().length > 0) {
    return { lang: mapLanguageCode(code), source: 'from' };
  }
  return { lang: 'en', source: 'default' };
}

/**
 * Persist language on the user row and refresh the cache fast path.
 * `saveUserLang(tgId, lang)` is injected.
 *
 * @param {{ cache: { set: Function }, saveUserLang: Function, tgId: string|number, lang: string }} args
 */
export async function setLang({ cache, saveUserLang, tgId, lang }) {
  const mapped = mapLanguageCode(lang);
  const id = requireTgId(tgId);
  if (typeof saveUserLang !== 'function') {
    throw new TypeError('setLang expects saveUserLang()');
  }
  if (cache === null || typeof cache !== 'object' || typeof cache.set !== 'function') {
    throw new TypeError('language cache client is missing set()');
  }
  await saveUserLang(id, mapped);
  // langKey has no explicit TTL (spec §5.4 "none (30 d)").
  await cache.set(KEYS.langKey(id), mapped);
  return mapped;
}
