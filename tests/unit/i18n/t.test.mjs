// Unit tests for tgcloud/lib/i18n/t.js and the three catalogs (task 1.4;
// spec §13; QA §10). Pure Node: no SDK imports.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import t, {
  CATALOGS,
  LANGS,
  PLURAL_CATEGORIES,
  RTL_LANGS,
  dir,
  formatDate,
  formatDateTime,
  getCatalog,
  hasKey,
  interpolate,
  isRtl,
  isStrictMissingKeys,
  isSupportedLang,
  pluralCategory,
  resolveLang,
  rtlAttrs,
  setStrictMissingKeys,
} from '../../../tgcloud/lib/i18n/t.js';

test('catalogs load as flat string maps for en/fa/ru', () => {
  assert.deepEqual(LANGS, ['en', 'fa', 'ru']);
  assert.deepEqual(RTL_LANGS, ['fa']);
  assert.ok(PLURAL_CATEGORIES.includes('one'));
  for (const lang of LANGS) {
    const catalog = CATALOGS[lang];
    assert.ok(Object.keys(catalog).length > 100, `${lang} catalog seeded`);
    for (const [key, value] of Object.entries(catalog)) {
      assert.equal(typeof key, 'string');
      assert.equal(typeof value, 'string', `${lang}.${key}`);
      assert.ok(value.length > 0, `${lang}.${key} must not be empty`);
    }
  }
  assert.equal(getCatalog('en'), CATALOGS.en);
  assert.equal(hasKey('en', 'common.yes'), true);
  assert.equal(hasKey('en', 'no.such.key'), false);
});

test('t() interpolates {placeholder} tokens in every language', () => {
  assert.equal(t('en', 'wiz.review.title', { id: 42 }), '📝 Giveaway #42 · draft');
  assert.match(t('fa', 'wiz.review.title', { id: 42 }), /#42/);
  assert.equal(t('ru', 'wiz.review.title', { id: 42 }), '📝 Розыгрыш #42 · черновик');

  const ru = t('ru', 'launch.confirmScheduled', {
    id: 7,
    channel: 'Канал',
    time: '18:00',
  });
  assert.match(ru, /#7/);
  assert.match(ru, /«Канал»/);
  assert.match(ru, /18:00/);

  assert.equal(t('en', 'results.more', { n: 980 }), '+980 more');
  assert.equal(t('fa', 'results.more', { n: 980 }), '+980 بیشتر');
  assert.equal(t('ru', 'results.more', { n: 980 }), '+980 ещё');

  assert.equal(t('en', 'wiz.review.off', { n: 3 }), 'Off (3)');
  assert.equal(t('fa', 'wiz.review.off', { n: 3 }), 'خاموش (3)');
});

test('interpolate replaces known tokens, keeps unknown ones and validates input', () => {
  assert.equal(interpolate('Hello {name}, {n} left', { name: 'Ada', n: 2 }), 'Hello Ada, 2 left');
  assert.equal(interpolate('Hello {name}', {}), 'Hello {name}');
  assert.equal(interpolate('Only {n}'), 'Only {n}');
  assert.throws(() => interpolate(42, {}), TypeError);
  assert.throws(() => interpolate('x', null), TypeError);
  assert.throws(() => interpolate('x', []), TypeError);
});

test('missing keys throw in test runtime and return the key in production path', () => {
  // The unit runner passes a tests/... path, so strict mode is active by default.
  assert.equal(isStrictMissingKeys(), true);
  assert.throws(() => t('en', 'missing.key'), /missing key "missing\.key"/);
  assert.throws(() => t('en', '', {}, { strict: true }), /key must be a non-empty string/);

  // Production path (explicit or via the module switch) returns the key.
  assert.equal(t('en', 'missing.key', {}, { strict: false }), 'missing.key');
  assert.equal(t('en', '', {}, { strict: false }), '');

  const previous = isStrictMissingKeys();
  try {
    setStrictMissingKeys(false);
    assert.equal(isStrictMissingKeys(), false);
    assert.equal(t('fa', 'missing.key'), 'missing.key');
    setStrictMissingKeys(true);
    assert.equal(isStrictMissingKeys(), true);
    assert.throws(() => t('ru', 'missing.key'), /missing key/);
  } finally {
    setStrictMissingKeys(previous);
  }
});

test('t() validates params and falls back to English for unknown languages', () => {
  assert.equal(isSupportedLang('fa'), true);
  assert.equal(isSupportedLang('de'), false);
  assert.equal(isSupportedLang(null), false);
  assert.equal(resolveLang('de'), 'en');
  assert.equal(t('de', 'common.yes'), 'Yes');
  assert.throws(() => t('en', 'common.yes', null), TypeError);
  assert.throws(() => t('en', 'common.yes', []), TypeError);
});

test('Intl.PluralRules categories differ per language for participant counts', () => {
  assert.equal(pluralCategory('en', 1), 'one');
  assert.equal(pluralCategory('en', 0), 'other');
  assert.equal(pluralCategory('en', 5), 'other');

  assert.equal(pluralCategory('fa', 0), 'one');
  assert.equal(pluralCategory('fa', 1), 'one');
  assert.equal(pluralCategory('fa', 2), 'other');

  assert.equal(pluralCategory('ru', 1), 'one');
  assert.equal(pluralCategory('ru', 2), 'few');
  assert.equal(pluralCategory('ru', 5), 'many');
  assert.equal(pluralCategory('ru', 11), 'many');
  assert.equal(pluralCategory('ru', 21), 'one');

  assert.throws(() => pluralCategory('en', NaN), TypeError);
  assert.throws(() => pluralCategory('en', Infinity), TypeError);
  assert.throws(() => pluralCategory('en', '1'), TypeError);
});

test('t() selects the correct "N participants" plural form per language', () => {
  assert.equal(t('en', 'results.participants', { n: 1 }), '1 participant');
  assert.equal(t('en', 'results.participants', { n: 2 }), '2 participants');
  assert.equal(t('en', 'results.participants', { n: 0 }), '0 participants');

  assert.equal(t('fa', 'results.participants', { n: 1 }), '1 شرکت‌کننده');
  assert.equal(t('fa', 'results.participants', { n: 2 }), '2 شرکت‌کننده');

  assert.equal(t('ru', 'results.participants', { n: 1 }), '1 участник');
  assert.equal(t('ru', 'results.participants', { n: 2 }), '2 участника');
  assert.equal(t('ru', 'results.participants', { n: 5 }), '5 участников');
  assert.equal(t('ru', 'results.participants', { n: 11 }), '11 участников');
  assert.equal(t('ru', 'results.participants', { n: 21 }), '21 участник');
  assert.equal(t('ru', 'results.participants', { n: 1.5 }), '1.5 участника');

  assert.equal(t('en', 'tokens.count', { n: 1 }), '1 token');
  assert.equal(t('en', 'tokens.count', { n: 4 }), '4 tokens');
  assert.equal(t('ru', 'tokens.count', { n: 4 }), '4 токена');
  assert.equal(t('ru', 'tokens.count', { n: 5 }), '5 токенов');

  assert.equal(t('en', 'draw.participants', { n: 1 }), '1 participant entered');
  assert.equal(t('en', 'draw.participants', { n: 3 }), '3 participants entered');
  assert.equal(t('ru', 'draw.participants', { n: 3 }), '3 участника приняли участие');
  assert.equal(t('ru', 'draw.participants', { n: 5 }), '5 участников приняли участие');
});

test('formatDate/formatDateTime delegate to the Intl timezone module', () => {
  assert.equal(typeof formatDate, 'function');
  assert.equal(formatDateTime, formatDate);
  assert.equal(dir('fa'), 'rtl');
  assert.equal(isRtl('en'), false);
  assert.equal(dir('ru'), 'ltr');
  assert.deepEqual(rtlAttrs('fa'), { lang: 'fa', dir: 'rtl' });
  assert.deepEqual(rtlAttrs('de'), { lang: 'en', dir: 'ltr' });
});

test('default export is t()', () => {
  assert.equal(t('en', 'common.yes'), 'Yes');
  assert.equal(t('fa', 'common.no'), 'خیر');
  assert.equal(t('ru', 'common.no'), 'Нет');
});
