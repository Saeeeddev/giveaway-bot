// Unit tests for tgcloud/lib/render/markup.js (task 1.3; spec §7.1 R4/L13,
// §13; QA §3 buttons/date rows). Pure Node: no SDK imports.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  text,
  bold,
  italic,
  link,
  customEmoji,
  dateTime,
  parts,
} from '../../../tgcloud/lib/render/markup.js';

test('text, bold and italic build inline rich-text nodes', () => {
  assert.deepEqual(text('Hello'), { type: 'text', text: 'Hello' });
  assert.deepEqual(text(3), { type: 'text', text: '3' });
  assert.deepEqual(bold('Draft'), { type: 'bold', text: 'Draft' });
  assert.deepEqual(italic('note'), { type: 'italic', text: 'note' });
  assert.throws(() => text(null), TypeError);
  assert.throws(() => bold({}), TypeError);
  assert.throws(() => italic(undefined), TypeError);
});

test('link accepts http(s) and tg URLs and rejects other schemes', () => {
  assert.deepEqual(link('News', 'https://t.me/news'), {
    type: 'link',
    text: 'News',
    url: 'https://t.me/news',
  });
  assert.equal(link('Post', 'tg://user?id=1').url, 'tg://user?id=1');
  assert.throws(() => link('', 'https://t.me/news'), TypeError);
  assert.throws(() => link('Bad', 'javascript:alert(1)'), TypeError);
  assert.throws(() => link('Bad', ''), TypeError);
});

test('customEmoji emits tgiosicons ids only with owner Premium and degrades per field', () => {
  const ids = { MENU: '5368324170671202286' };
  assert.deepEqual(customEmoji('MENU', 'Menu', { ownerHasPremium: true, ids }), {
    type: 'custom_emoji',
    custom_emoji_id: '5368324170671202286',
    alternative_text: 'Menu',
  });
  assert.deepEqual(customEmoji('MENU', 'منو', { ownerHasPremium: false, ids }), {
    type: 'text',
    text: 'منو',
  });
  assert.deepEqual(customEmoji('NOPE', 'Меню', { ownerHasPremium: true, ids }), {
    type: 'text',
    text: 'Меню',
  });
  assert.throws(() => customEmoji('MENU', null, { ownerHasPremium: true, ids }), TypeError);
});

test('dateTime formats in the user locale and keeps unix seconds', () => {
  const unix = Math.floor(Date.UTC(2026, 8, 30, 18, 0) / 1000);
  const en = dateTime(unix, 0, 'en');
  assert.equal(en.type, 'date_time');
  assert.equal(en.unix_time, unix);
  assert.equal(typeof en.text, 'string');
  assert.ok(en.text.length > 0);

  const fa = dateTime(unix + 0.9, 210, 'fa');
  assert.equal(fa.unix_time, unix);
  assert.match(fa.text, /[\u06F0-\u06F9]/, 'FA uses Persian-calendar digits');

  const ru = dateTime(unix, -180, 'ru');
  assert.equal(ru.type, 'date_time');
  assert.ok(ru.text.length > 0);
});

test('parts flattens arrays, drops nullish values and passes rich nodes through', () => {
  const emoji = { type: 'custom_emoji', custom_emoji_id: '1', alternative_text: 'x' };
  assert.deepEqual(parts('a', null, ['b', undefined, [emoji]], 3), [
    { type: 'text', text: 'a' },
    { type: 'text', text: 'b' },
    emoji,
    { type: 'text', text: '3' },
  ]);
  assert.deepEqual(parts(), []);
  assert.throws(() => parts(true), TypeError);
});
