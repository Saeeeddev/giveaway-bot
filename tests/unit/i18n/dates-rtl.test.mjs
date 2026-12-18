// Date formatting and RTL marker tests for i18n (task 1.4; spec §13; QA §10).
// Pure Node: delegates dates to lib/time/tz.js and asserts RTL only for fa.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  dir,
  formatDate,
  formatDateTime,
  isRtl,
  rtlAttrs,
} from '../../../tgcloud/lib/i18n/t.js';
import { unixToLocalFormat } from '../../../tgcloud/lib/time/tz.js';

const UNIX = 1700000000; // 2023-11-14T22:13:20Z
const TEHRAN_OFFSET = 210; // +03:30 fixed stored offset

test('RTL marker applies only to Farsi', () => {
  assert.equal(isRtl('fa'), true);
  assert.equal(isRtl('en'), false);
  assert.equal(isRtl('ru'), false);
  assert.equal(isRtl('de'), false);
  assert.equal(isRtl(null), false);

  assert.equal(dir('fa'), 'rtl');
  assert.equal(dir('en'), 'ltr');
  assert.equal(dir('ru'), 'ltr');
  assert.deepEqual(rtlAttrs('fa'), { lang: 'fa', dir: 'rtl' });
  assert.deepEqual(rtlAttrs('en'), { lang: 'en', dir: 'ltr' });
  assert.deepEqual(rtlAttrs('ru'), { lang: 'ru', dir: 'ltr' });
});

test('FA dates use the Persian calendar and native locale through Intl', () => {
  const formatted = formatDate(UNIX, TEHRAN_OFFSET, 'fa');
  assert.equal(formatted, unixToLocalFormat(UNIX, TEHRAN_OFFSET, 'fa'));
  assert.match(formatted, /۱۴۰۲/); // Persian year 1402 (Gregorian 2023)
  assert.match(formatted, /آبان/); // Persian month Aban
  assert.match(formatted, /۲۴/); // local day 24 after +03:30
  assert.equal(formatted.includes('2023'), false);
});

test('RU dates use 24-hour format and EN keeps its locale default', () => {
  const ru = formatDate(UNIX, TEHRAN_OFFSET, 'ru');
  assert.match(ru, /01:43/);
  assert.equal(ru.includes('AM'), false);
  assert.equal(ru.includes('PM'), false);
  assert.match(ru, /2023/);

  const en = formatDate(UNIX, TEHRAN_OFFSET, 'en');
  assert.match(en, /1:43\s?AM/);
  assert.match(en, /2023/);

  assert.equal(formatDateTime(UNIX, TEHRAN_OFFSET, 'en'), en);
  assert.notEqual(en, ru);
  assert.notEqual(en, formatDate(UNIX, TEHRAN_OFFSET, 'fa'));
});

test('unknown languages fall back to English formatting and invalid input throws', () => {
  assert.equal(formatDate(UNIX, TEHRAN_OFFSET, 'de'), formatDate(UNIX, TEHRAN_OFFSET, 'en'));
  assert.throws(() => formatDate(NaN, TEHRAN_OFFSET, 'en'), TypeError);
  assert.throws(() => formatDate(UNIX, 99999, 'en'), RangeError);
});
