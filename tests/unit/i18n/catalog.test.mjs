// Catalog completeness and seeding tests (task 1.4; spec §13, feature screen
// walk §3/§4.1–§4.7, spec §11.2). Pure Node.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import en from '../../../tgcloud/lib/i18n/en.js';
import fa from '../../../tgcloud/lib/i18n/fa.js';
import ru from '../../../tgcloud/lib/i18n/ru.js';
import { PARSE_ERROR_KEYS } from '../../../tgcloud/lib/text/parse.js';

const catalogs = { en, fa, ru };

const REQUIRED_PREFIXES = [
  'menu.',
  'hub.',
  'wiz.step1.',
  'wiz.step2.',
  'wiz.step3.',
  'wiz.step4.',
  'wiz.step5.',
  'wiz.step6.',
  'wiz.step7.',
  'wiz.tz.',
  'wiz.review.',
  'review.',
  'launch.',
  'manage.',
  'edit.',
  'conditions.',
  'mygiveaways.',
  'profile.',
  'stars.',
  'stats.',
  'referrals.',
  'commands.',
  'news.',
  'support.',
  'lang.',
  'adm.overview.',
  'adm.broadcast.',
  'adm.giveaways.',
  'adm.users.',
  'adm.admins.',
  'adm.audit.',
  'errors.',
  'ma.',
  'draw.',
  'tokens.',
  'results.',
];

const REQUIRED_EXACT_KEYS = [
  'wiz.review.off',
  'wiz.review.allSettings',
  'wiz.step7c.title',
  'wiz.step7c.separatePost',
  'wiz.step7c.replyToPost',
  'wiz.step7c.editOriginal',
  'review.separatePost',
  'review.replyToPost',
  'review.editOriginal',
  'results.more',
  'conditions.oneDevice',
  'conditions.oneDeviceNote',
  'lang.header',
  'lang.mainMenu',
  ...Object.values(PARSE_ERROR_KEYS),
];

test('all three catalogs seed every required key family and task-1.2 error key', () => {
  assert.equal(Object.values(PARSE_ERROR_KEYS).length, 8);
  for (const lang of ['en', 'fa', 'ru']) {
    const catalog = catalogs[lang];
    for (const prefix of REQUIRED_PREFIXES) {
      assert.ok(
        Object.keys(catalog).some((key) => key.startsWith(prefix)),
        `${lang} missing key family ${prefix}*`,
      );
    }
    for (const key of REQUIRED_EXACT_KEYS) {
      assert.equal(
        Object.prototype.hasOwnProperty.call(catalog, key),
        true,
        `${lang} missing required key ${key}`,
      );
    }
  }
});

test('admin console seeds all §11.2 screens', () => {
  for (const screen of ['overview', 'broadcast', 'giveaways', 'users', 'admins', 'audit']) {
    for (const lang of ['en', 'fa', 'ru']) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(catalogs[lang], `adm.${screen}.title`),
        `${lang} missing adm.${screen}.title`,
      );
      assert.ok(
        Object.prototype.hasOwnProperty.call(catalogs[lang], `adm.menu.${screen}`),
        `${lang} missing adm.menu.${screen}`,
      );
    }
  }
});

test('placeholder counts stay identical to English for required templates', () => {
  for (const key of ['wiz.review.off', 'results.more', 'launch.confirmScheduled', 'conditions.accountLevel']) {
    const count = (text) => (text.match(/\{[A-Za-z0-9_]+\}/g) ?? []).sort().join(',');
    const expected = count(catalogs.en[key]);
    for (const lang of ['fa', 'ru']) {
      assert.equal(count(catalogs[lang][key]), expected, `${lang}.${key}`);
    }
  }
});

test('fa/ru copy is written natively and the multilingual header is shared', () => {
  const faText = /[\u0600-\u06FF]/;
  const ruText = /[\u0400-\u04FF]/;
  for (const key of ['menu.giveaways', 'hub.createGiveaway', 'wiz.step4.title', 'conditions.oneDevice']) {
    assert.equal(faText.test(fa[key]), true, `fa.${key}`);
    assert.equal(ruText.test(ru[key]), true, `ru.${key}`);
    assert.notEqual(fa[key], en[key], `fa.${key} should be localized`);
    assert.notEqual(ru[key], en[key], `ru.${key} should be localized`);
  }
  // F §4.7 multilingual header is readable in all three languages.
  assert.equal(en['lang.header'], 'Language · زبان · Язык');
  assert.equal(fa['lang.header'], en['lang.header']);
  assert.equal(ru['lang.header'], en['lang.header']);
  assert.match(en['lang.header'], /Language/);
  assert.match(en['lang.header'], /زبان/);
  assert.match(en['lang.header'], /Язык/);
});

test('excluded Phase-1 labels do not leak into the catalogs', () => {
  for (const catalog of Object.values(catalogs)) {
    for (const key of Object.keys(catalog)) {
      assert.equal(key.startsWith('menu.subscription'), false);
      assert.equal(key.startsWith('menu.topChats'), false);
      assert.equal(key.includes('giftLink'), false);
      assert.equal(key.includes('resultsVideo'), false);
      assert.equal(key.includes('nftInProfile'), false);
    }
    const values = Object.values(catalog).join('\n');
    assert.equal(values.includes('Gift link'), false);
    assert.equal(values.includes('Results video'), false);
    assert.equal(values.includes('NFT in the profile'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(catalog, 'review.samePost'), false);
  }
});

test('token reward copy matches the 1/5/10 friend rules', () => {
  assert.equal(en['wiz.review.off'], 'Off ({n})');
  assert.equal(en['results.more'], '+{n} more');
  assert.match(en['referrals.rewardNote'], /\+1 token/);
  assert.match(en['referrals.rewardNote'], /5th friend/);
  assert.match(en['referrals.rewardNote'], /10th friend/);
  assert.match(fa['referrals.rewardNote'], /\+۱ توکن/);
});
