// Unit tests for tgcloud/lib/render/buttons.js (task 1.3; spec §7.1, §6.2;
// QA §3 buttons row; feature §2). Pure Node: no SDK imports.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CALLBACK_AREAS,
  CALLBACK_DATA_MAX_BYTES,
  MAX_INSIDE_PER_ROW,
  MAX_OUTSIDE_PER_ROW,
  utf8ByteLength,
  assertCallbackData,
  pack,
  styleValue,
  insideRows,
  insideButtonRow,
  buttonsBlock,
  outsideRows,
  outsideButtonRow,
  inlineKeyboard,
} from '../../../tgcloud/lib/render/buttons.js';

const PREMIUM = Object.freeze({
  ownerHasPremium: true,
  ids: { MENU: '5368324170671202286', CREATE: '5368324170671202287' },
});
const NO_PREMIUM = Object.freeze({ ownerHasPremium: false, ids: PREMIUM.ids });

test('utf8ByteLength counts UTF-8 bytes without Buffer', () => {
  assert.equal(utf8ByteLength('abc'), 3);
  assert.equal(utf8ByteLength('é'), 2);
  assert.equal(utf8ByteLength('م'), 2);
  assert.equal(utf8ByteLength('🙂'), 4);
  assert.equal(utf8ByteLength(''), 0);
  assert.throws(() => utf8ByteLength(1), TypeError);
});

test('pack builds every §6.2 grammar shape', () => {
  assert.equal(pack('menu', 'giveaways'), 'menu:giveaways');
  assert.equal(pack('gw', 'launch', 1024), 'gw:launch:1024');
  assert.equal(pack('gw', 'join', 1024), 'gw:join:1024');
  assert.equal(pack('nav', 'page', 3), 'nav:page:3');
  assert.equal(pack('gw', 'edit', 1024, 'filters'), 'gw:edit:1024:filters');
  assert.equal(pack('lang', 'set', 'fa'), 'lang:set:fa');
  assert.equal(pack('wiz', 'step', 7), 'wiz:step:7');
  assert.equal(pack('adm', 'users', 2), 'adm:users:2');
  assert.equal(pack('gw', 'join', 0), 'gw:join:0');
});

test('pack enforces areas, action/id/arg shape and the 64-byte budget', () => {
  assert.deepEqual(CALLBACK_AREAS, ['menu', 'gw', 'wiz', 'lang', 'adm', 'nav']);
  assert.throws(() => pack('bad', 'go'), RangeError);
  assert.throws(() => pack('menu', '-bad'), TypeError);
  assert.throws(() => pack('menu', ''), TypeError);
  assert.throws(() => pack('menu', 'go', 'bad id'), TypeError);
  assert.throws(() => pack('menu', 'go', 'id', 'bad arg!'), TypeError);
  assert.throws(() => pack('menu', 'go', undefined, 'arg'), TypeError);
  assert.equal(CALLBACK_DATA_MAX_BYTES, 64);

  const id = 'a'.repeat(40);
  const arg = 'b'.repeat(40);
  assert.throws(() => pack('gw', 'launch', id, arg), RangeError);

  const max = pack('gw', 'launch', 'a'.repeat(40), 'b'.repeat(12));
  assert.ok(utf8ByteLength(max) <= 64);
});

test('assertCallbackData validates pre-built data', () => {
  assert.equal(assertCallbackData('menu:giveaways'), 'menu:giveaways');
  assert.throws(() => assertCallbackData(''), TypeError);
  assert.throws(() => assertCallbackData('not-a-callback'), TypeError);
  assert.throws(() => assertCallbackData(`gw:launch:${'a'.repeat(60)}`), RangeError);
  assert.throws(() => assertCallbackData(42), TypeError);
});

test('styleValue maps feature colours to Bot API styles and omits default', () => {
  assert.equal(styleValue('green'), 'success');
  assert.equal(styleValue('blue'), 'primary');
  assert.equal(styleValue('red'), 'danger');
  assert.equal(styleValue('default'), null);
  assert.equal(styleValue(undefined), null);
  assert.equal(styleValue(null), null);
  assert.equal(styleValue('danger'), 'danger');
  assert.throws(() => styleValue('purple'), RangeError);
});

test('insideRows builds a centered RichBlockButtons block with at most 8/row', () => {
  const block = insideRows(
    [
      [
        { label: 'Create', callback: pack('wiz', 'start'), color: 'green' },
        { label: 'My giveaways', callback: pack('menu', 'mygiveaways'), color: 'blue' },
      ],
      [{ label: 'Delete', callback: pack('gw', 'delete', 7), color: 'red' }],
    ],
  );
  assert.equal(block.type, 'buttons');
  assert.equal(block.align, 'center');
  assert.equal(block.rows.length, 2);
  assert.equal(block.rows[0][0].style, 'success');
  assert.equal(block.rows[0][1].style, 'primary');
  assert.equal(block.rows[1][0].style, 'danger');
  assert.equal(block.rows[0][0].callback_data, 'wiz:start');

  const defaultStyle = insideButtonRow([{ label: 'Menu', callback: 'menu:main' }]);
  assert.equal(defaultStyle.type, 'buttons');
  assert.equal('style' in defaultStyle.rows[0][0], false);
});

test('insideRows rejects >8 per row and malformed descriptors', () => {
  assert.equal(MAX_INSIDE_PER_ROW, 8);
  const four = Array.from({ length: 4 }, (_, i) => ({ label: `b${i}`, callback: 'menu:main' }));
  assert.equal(insideRows([four]).rows[0].length, 4);
  const nine = Array.from({ length: 9 }, (_, i) => ({ label: `b${i}`, callback: 'menu:main' }));
  assert.throws(() => insideRows([nine]), RangeError);
  assert.throws(() => insideRows([]), TypeError);
  assert.throws(() => insideRows([[]]), TypeError);
  assert.throws(() => insideRows(['nope']), TypeError);
  assert.throws(() => insideButtonRow([{ callback: 'menu:main' }]), TypeError);
  assert.throws(() => insideButtonRow([{ label: '', callback: 'menu:main' }]), TypeError);
  assert.throws(() => insideButtonRow([{ label: 'X' }]), TypeError);
  assert.throws(() => insideButtonRow([{ label: 'X', callback: 'bad' }]), TypeError);
  assert.throws(() => insideButtonRow([{ label: 'X', callback: 'menu:go', style: 'x' }]), RangeError);
  assert.equal(typeof buttonsBlock, 'function');
});

test('inside-box custom emoji is injected only with owner Premium (L13/R4)', () => {
  const withPremium = insideButtonRow(
    [{ label: 'Menu', callback: 'menu:main', emoji: 'MENU' }],
    PREMIUM,
  );
  const richText = withPremium.rows[0][0].text;
  assert.ok(Array.isArray(richText));
  assert.equal(richText[0].type, 'custom_emoji');
  assert.equal(richText[0].custom_emoji_id, '5368324170671202286');
  assert.equal(richText[0].alternative_text, '⌨');
  assert.equal(richText[1].text, ' Menu');

  const withoutPremium = insideButtonRow(
    [{ label: 'منو', callback: 'menu:main', emoji: 'MENU' }],
    NO_PREMIUM,
  );
  assert.equal(withoutPremium.rows[0][0].text, 'منو');

  const unknownEmoji = insideButtonRow(
    [{ label: 'Меню', callback: 'menu:main', emoji: 'NOPE' }],
    PREMIUM,
  );
  assert.equal(unknownEmoji.rows[0][0].text, 'Меню');
});

test('outsideRows builds an InlineKeyboardMarkup with styles and links', () => {
  const markup = outsideRows([
    [
      { label: 'Profile', callback: pack('menu', 'profile'), color: 'blue' },
      { label: 'Referrals', callback: pack('menu', 'referrals') },
    ],
    [
      { label: 'News', url: 'https://t.me/news' },
      { label: 'Support', url: 'https://t.me/support', color: 'green' },
    ],
  ]);
  assert.ok(Array.isArray(markup.inline_keyboard));
  assert.equal(markup.inline_keyboard[0][0].style, 'primary');
  assert.equal('style' in markup.inline_keyboard[0][1], false);
  assert.equal(markup.inline_keyboard[1][0].url, 'https://t.me/news');
  assert.equal(markup.inline_keyboard[1][1].style, 'success');
  assert.equal(typeof outsideButtonRow, 'function');
  assert.equal(typeof inlineKeyboard, 'function');
});

test('outside-box custom emoji uses icon_custom_emoji_id only with Premium', () => {
  const withPremium = outsideButtonRow(
    [{ label: 'Profile', callback: 'menu:profile', emoji: 'MENU' }],
    PREMIUM,
  );
  assert.equal(withPremium.inline_keyboard[0][0].icon_custom_emoji_id, '5368324170671202286');

  const withoutPremium = outsideButtonRow(
    [{ label: 'Profile', callback: 'menu:profile', emoji: 'MENU' }],
    NO_PREMIUM,
  );
  assert.equal('icon_custom_emoji_id' in withoutPremium.inline_keyboard[0][0], false);
});

test('outsideRows supports disabled buttons as a DisabledButton object', () => {
  const markup = outsideButtonRow([
    { label: 'Create a game', callback: 'menu:createGame', disabled: true },
  ]);
  assert.deepEqual(markup.inline_keyboard[0][0].disabled, {});
});

test('outsideRows rejects malformed rows and >8 per row', () => {
  assert.equal(MAX_OUTSIDE_PER_ROW, 8);
  const nine = Array.from({ length: 9 }, (_, i) => ({ label: `b${i}`, callback: 'menu:main' }));
  assert.throws(() => outsideRows([nine]), RangeError);
  assert.throws(() => outsideRows([]), TypeError);
  assert.throws(() => outsideRows([['nope']]), TypeError);
  assert.throws(() => outsideButtonRow([{ label: 'X' }]), TypeError);
  assert.throws(() => outsideButtonRow([{ label: 'X', url: '' }]), TypeError);
  assert.throws(() => outsideButtonRow([{ label: 'X', callback: 'bad' }]), TypeError);
});

test('property: every generated callback_data across the grammar is ≤64 bytes', () => {
  const callbacks = [];
  const ids = [undefined, 0, 1024, 'a'.repeat(40)];
  const args = [undefined, 'fa', 'b'.repeat(40)];

  for (const area of CALLBACK_AREAS) {
    for (const id of ids) {
      for (const arg of args) {
        try {
          callbacks.push(pack(area, 'launch', id, arg));
        } catch (error) {
          assert.ok(
            error instanceof RangeError || error instanceof TypeError,
            `${area} ${id} ${arg}: ${error.message}`,
          );
        }
      }
    }
  }

  assert.ok(callbacks.length > 0);
  for (const callback of callbacks) {
    assert.ok(utf8ByteLength(callback) <= 64, callback);
    assert.equal(assertCallbackData(callback), callback);
  }

  const inside = insideRows(callbacks.map((callback) => [{ label: 'x', callback }]));
  const outside = outsideRows(callbacks.map((callback) => [{ label: 'x', callback }]));
  const all = [
    ...inside.rows.flat(),
    ...outside.inline_keyboard.flat(),
  ];
  for (const button of all) {
    assert.ok(utf8ByteLength(button.callback_data) <= 64);
  }
});
