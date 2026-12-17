// Screen-catalog framework tests (task 1.3; spec §7.1 R1; QA §3 screens row,
// QA §10). Pure Node: no SDK imports.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  SCREEN_MAX_BYTES,
  SCREEN_LANGS,
  defineScreen,
  registerScreen,
  registerScreens,
  hasScreen,
  getScreen,
  listScreenIds,
  listScreens,
  unregisterScreen,
  collectRenderExports,
  findUnregisteredRenderers,
  assertInventoryComplete,
  screenByteSize,
  validateScreen,
  assertScreen,
} from '../../../tgcloud/lib/render/screens/catalog.js';
import { table } from '../../../tgcloud/lib/render/table.js';
import { insideButtonRow, outsideButtonRow, pack } from '../../../tgcloud/lib/render/buttons.js';
import { utf8ByteLength } from '../../../tgcloud/lib/render/buttons.js';

const SCREENS_DIR = fileURLToPath(new URL('../../../tgcloud/lib/render/screens/', import.meta.url));

function fixtures(labels = { en: 'Fixture', fa: 'نمونه', ru: 'Пример' }) {
  return SCREEN_LANGS.map((lang) => ({ name: `default-${lang}`, lang, label: labels[lang] }));
}

function fixtureRender(fixture) {
  return {
    blocks: [
      table([['Winners', 10]], { header: ['Key', 'Value'] }),
      insideButtonRow([
        { label: fixture.label, callback: pack('menu', 'mygiveaways'), color: 'blue' },
      ]),
    ],
    replyMarkup: outsideButtonRow([
      { label: fixture.label, callback: pack('menu', 'main'), color: 'red' },
    ]),
    meta: { screen: 'fixtureScreen', lang: fixture.lang },
  };
}

function collectCallbacks(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectCallbacks(item, out);
  } else if (value && typeof value === 'object') {
    if (typeof value.callback_data === 'string') out.push(value.callback_data);
    for (const child of Object.values(value)) collectCallbacks(child, out);
  }
  return out;
}

test('catalog starts empty and registry lookups are explicit', () => {
  assert.deepEqual(listScreenIds(), []);
  assert.deepEqual(listScreens(), []);
  assert.equal(hasScreen('missing'), false);
  assert.throws(() => getScreen('missing'), RangeError);
});

test('registerScreen stores an immutable entry with localized fixtures', () => {
  const entry = registerScreen({
    id: 'fixtureScreen',
    render: fixtureRender,
    fixtures: fixtures(),
  });
  assert.equal(entry.id, 'fixtureScreen');
  assert.equal(hasScreen('fixtureScreen'), true);
  assert.deepEqual(listScreenIds(), ['fixtureScreen']);
  assert.equal(getScreen('fixtureScreen').render, fixtureRender);
  assert.equal(Object.isFrozen(entry), true);
  assert.equal(Object.isFrozen(entry.fixtures), true);
});

test('every catalog fixture renders a valid screen with ≤64-byte callbacks', () => {
  for (const entry of listScreens()) {
    for (const fixture of entry.fixtures) {
      const screen = entry.render(fixture);
      assert.equal(validateScreen(screen), screen);
      assert.ok(screenByteSize(screen) <= SCREEN_MAX_BYTES);
      const callbacks = collectCallbacks(screen);
      assert.ok(callbacks.length > 0);
      for (const callback of callbacks) {
        assert.ok(utf8ByteLength(callback) <= 64, callback);
      }
      // No English leakage: the fixture label flows through unchanged in all
      // three languages (the caller owns localization).
      const insideText = screen.blocks[1].rows[0][0].text;
      const outsideText = screen.replyMarkup.inline_keyboard[0][0].text;
      assert.equal(insideText, fixture.label);
      assert.equal(outsideText, fixture.label);
    }
  }
});

test('duplicate screen ids and malformed definitions are rejected', () => {
  assert.throws(
    () =>
      registerScreen({
        id: 'fixtureScreen',
        render: fixtureRender,
        fixtures: fixtures(),
      }),
    RangeError,
  );

  assert.throws(() => defineScreen(null), TypeError);
  assert.throws(() => defineScreen({ id: '1bad', render: fixtureRender, fixtures: fixtures() }), TypeError);
  assert.throws(() => defineScreen({ id: 'x', render: 'nope', fixtures: fixtures() }), TypeError);
  assert.throws(() => defineScreen({ id: 'x', render: fixtureRender, fixtures: [] }), TypeError);
  assert.throws(
    () => defineScreen({ id: 'x', render: fixtureRender, fixtures: ['nope'] }),
    TypeError,
  );
  assert.throws(
    () => defineScreen({ id: 'x', render: fixtureRender, fixtures: [{ lang: 'en' }] }),
    TypeError,
  );
  assert.throws(
    () => defineScreen({ id: 'x', render: fixtureRender, fixtures: [{ name: 'a', lang: 'de' }] }),
    TypeError,
  );
  assert.throws(() => registerScreens('nope'), TypeError);
});

test('unregisterScreen retires a screen and registerScreens registers many', () => {
  const one = () => ({ blocks: [], replyMarkup: null, meta: {} });
  const two = () => ({ blocks: [], replyMarkup: null, meta: {} });
  const entries = registerScreens([
    { id: 'tempOne', render: one, fixtures: fixtures() },
    { id: 'tempTwo', render: two, fixtures: fixtures() },
  ]);
  assert.equal(entries.length, 2);
  assert.equal(hasScreen('tempOne'), true);
  assert.equal(unregisterScreen('tempOne'), true);
  assert.equal(unregisterScreen('tempOne'), false);
  assert.equal(hasScreen('tempOne'), false);
  assert.equal(unregisterScreen('tempTwo'), true);
});

test('collectRenderExports finds render* functions only', () => {
  const ns = {
    renderBeta: () => {},
    renderAlpha: () => {},
    renderNotFunction: 1,
    notRender: () => {},
  };
  assert.deepEqual(collectRenderExports(ns), ['renderAlpha', 'renderBeta']);
  assert.throws(() => collectRenderExports(null), TypeError);
});

test('fixture-inventory diff flags unregistered render* exports', () => {
  function renderAlpha() {
    return { blocks: [], replyMarkup: null, meta: {} };
  }
  function renderBeta() {
    return { blocks: [], replyMarkup: null, meta: {} };
  }
  registerScreen({ id: 'inventoryAlpha', render: renderAlpha, fixtures: fixtures() });

  const modules = [{ file: 'screens/alpha.js', exports: { renderAlpha, renderBeta } }];
  assert.deepEqual(findUnregisteredRenderers(modules), [
    { file: 'screens/alpha.js', name: 'renderBeta' },
  ]);
  assert.throws(() => assertInventoryComplete(modules), /renderBeta/);
  assert.throws(() => findUnregisteredRenderers('nope'), TypeError);
  assert.throws(() => findUnregisteredRenderers([{ file: 'x' }]), TypeError);

  registerScreen({ id: 'inventoryBeta', render: renderBeta, fixtures: fixtures() });
  assert.deepEqual(findUnregisteredRenderers(modules), []);
  assert.doesNotThrow(() => assertInventoryComplete(modules));
  assert.equal(unregisterScreen('inventoryAlpha'), true);
  assert.equal(unregisterScreen('inventoryBeta'), true);
});

test('the real screens directory has no unregistered render* export', async () => {
  const modules = [];
  for (const name of fs.readdirSync(SCREENS_DIR)) {
    if (!name.endsWith('.js') || name === 'catalog.js') continue;
    const namespace = await import(pathToFileURL(path.join(SCREENS_DIR, name)).href);
    modules.push({ file: `screens/${name}`, exports: namespace });
  }
  assert.doesNotThrow(() => assertInventoryComplete(modules));
});

test('validateScreen accepts a well-formed screen spec', () => {
  const screen = fixtureRender(fixtures().find((fixture) => fixture.lang === 'en'));
  assert.equal(validateScreen(screen), screen);
  assert.equal(assertScreen(screen), screen);
  assert.ok(screenByteSize(screen) > 0);
});

test('validateScreen rejects shape violations', () => {
  assert.throws(() => validateScreen(null), TypeError);
  assert.throws(() => validateScreen({ meta: {} }), TypeError); // blocks required
  assert.throws(() => validateScreen({ blocks: 'nope', meta: {} }), TypeError);
  assert.throws(() => validateScreen({ blocks: [] }), TypeError); // meta required
  assert.throws(() => validateScreen({ blocks: [], meta: null }), TypeError);
  assert.throws(
    () => validateScreen({ blocks: [], replyMarkup: { inline_keyboard: 'nope' }, meta: {} }),
    TypeError,
  );
  assert.throws(() => validateScreen({ blocks: [null], meta: {} }), TypeError);
  assert.throws(() => validateScreen({ blocks: [{ text: 'no type' }], meta: {} }), TypeError);
});

test('validateScreen enforces inside/outside separation and no parse_mode', () => {
  assert.throws(
    () => validateScreen({ blocks: [{ type: 'inline_keyboard', rows: [] }], meta: {} }),
    TypeError,
  );
  assert.throws(
    () =>
      validateScreen({
        blocks: [{ type: 'table', reply_markup: { inline_keyboard: [] }, rows: [] }],
        meta: {},
      }),
    TypeError,
  );
  assert.throws(
    () =>
      validateScreen({
        blocks: [{ type: 'heading', text: 'x', parse_mode: 'HTML' }],
        meta: {},
      }),
    TypeError,
  );
  assert.throws(
    () =>
      validateScreen({
        blocks: [{ type: 'buttons', rows: [[{ text: 'x', type: 'inline_keyboard' }]] }],
        meta: {},
      }),
    TypeError,
  );
});

test('validateScreen enforces the callback grammar and the 64 KB payload guard', () => {
  const bad = {
    blocks: [{ type: 'buttons', rows: [[{ text: 'x', callback_data: 'not-a-callback' }]] }],
    meta: {},
  };
  assert.throws(() => validateScreen(bad), TypeError);

  const tooLong = {
    blocks: [
      {
        type: 'buttons',
        rows: [[{ text: 'x', callback_data: `gw:launch:${'a'.repeat(60)}` }]],
      },
    ],
    meta: {},
  };
  assert.throws(() => validateScreen(tooLong), RangeError);

  const screen = fixtureRender(fixtures().find((fixture) => fixture.lang === 'en'));
  assert.throws(() => validateScreen(screen, { maxBytes: 10 }), RangeError);
});
