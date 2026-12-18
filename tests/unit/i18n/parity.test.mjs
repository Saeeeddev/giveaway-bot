// i18n parity harness and export sync tests (task 1.4; QA §2.2, §10).
// Pure Node: consumes scripts/i18n-parity.mjs and scripts/export-messages.mjs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import en from '../../../tgcloud/lib/i18n/en.js';
import fa from '../../../tgcloud/lib/i18n/fa.js';
import ru from '../../../tgcloud/lib/i18n/ru.js';
import {
  findRawLeftovers,
  placeholdersOf,
  validateCatalogs,
} from '../../../scripts/i18n-parity.mjs';
import {
  MESSAGES_FILE,
  buildMessages,
  serializeMessages,
  validateMessagesExport,
} from '../../../scripts/export-messages.mjs';

const realCatalogs = { en, fa, ru };

test('real en/fa/ru catalogs pass key and placeholder parity', () => {
  assert.deepEqual(validateCatalogs(realCatalogs), []);
  assert.deepEqual(
    Object.keys(en).sort(),
    Object.keys(fa).sort(),
  );
  assert.deepEqual(
    Object.keys(en).sort(),
    Object.keys(ru).sort(),
  );
});

test('fake parity harness cases: missing key in one language fails', () => {
  const failures = validateCatalogs({
    en: { 'a.one': 'Hello', 'a.two': 'Two' },
    fa: { 'a.one': 'سلام' },
    ru: { 'a.one': 'Привет', 'a.two': 'Два' },
  });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /key parity failed/);
  assert.match(failures[0], /a\.two \(missing in fa\)/);
});

test('fake parity harness cases: placeholder name and count mismatches fail', () => {
  const mismatchedName = validateCatalogs({
    en: { 'a.one': 'Hi {name}', 'a.two': 'Ok' },
    fa: { 'a.one': 'سلام {user}', 'a.two': 'باشه' },
    ru: { 'a.one': 'Привет {name}', 'a.two': 'Ок' },
  });
  assert.equal(mismatchedName.length, 1);
  assert.match(mismatchedName[0], /placeholder parity failed/);
  assert.match(mismatchedName[0], /a\.one: en=\{name\} vs fa=\{user\}/);

  const mismatchedCount = validateCatalogs({
    en: { 'a.one': '{n} and {n} more' },
    fa: { 'a.one': '{n} بیشتر' },
    ru: { 'a.one': '{n} ещё и {n}' },
  });
  assert.match(mismatchedCount[0], /placeholder parity failed/);
  assert.match(mismatchedCount[0], /a\.one: en=\{n\},\{n\} vs fa=\{n\}/);
});

test('parity harness rejects empty/invalid catalogs', () => {
  assert.equal(validateCatalogs(null).length, 1);
  assert.match(validateCatalogs({ en: {}, fa: {}, ru: {} })[0], /no keys/);
  const invalid = validateCatalogs({ en: { a: 1 }, fa: {}, ru: {} });
  assert.match(invalid[0], /invalid or missing catalog map/);
});

test('placeholdersOf is sorted and preserves duplicate occurrences', () => {
  assert.deepEqual(placeholdersOf('{b} {a} {a}'), ['{a}', '{a}', '{b}']);
  assert.deepEqual(placeholdersOf('no placeholders'), []);
});

test('rendered-screen scanner flags raw ${ and {placeholder} leftovers', () => {
  const clean = { blocks: [{ type: 'text', text: 'Giveaway #42 · draft' }] };
  assert.deepEqual(findRawLeftovers(clean, 'fixture', []), []);

  const dirty = {
    blocks: [{ type: 'text', text: 'Hello ${name}' }, { rows: [['{n} participants']] }],
  };
  const found = findRawLeftovers(dirty, 'fixture', []);
  assert.equal(found.length, 2);
  assert.match(found[0], /fixture\.blocks\[0\]\.text/);
  assert.match(found[0], /\$\{name\}/);
  assert.match(found[1], /fixture\.blocks\[1\]\.rows\[0\]\[0\]/);
  assert.match(found[1], /\{n\}/);
});

test('committed miniapp/src/messages.json exists and is exactly in sync', () => {
  assert.equal(fs.existsSync(MESSAGES_FILE), true);
  assert.deepEqual(validateMessagesExport(realCatalogs, MESSAGES_FILE), []);

  const parsed = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
  assert.deepEqual(Object.keys(parsed), ['en', 'fa', 'ru']);
  assert.deepEqual(parsed.en, en);
  assert.deepEqual(parsed.fa, fa);
  assert.deepEqual(parsed.ru, ru);
});

test('buildMessages/serializeMessages are deterministic and sorted', () => {
  const built = buildMessages({
    en: { b: 'B', a: 'A' },
    fa: { b: 'ب', a: 'ا' },
    ru: { b: 'Б', a: 'А' },
  });
  assert.deepEqual(Object.keys(built), ['en', 'fa', 'ru']);
  assert.deepEqual(Object.keys(built.en), ['a', 'b']);
  const text = serializeMessages(built);
  assert.ok(text.endsWith('\n'));
  assert.equal(serializeMessages(buildMessages(realCatalogs)), serializeMessages(buildMessages(realCatalogs)));
  assert.throws(() => buildMessages({ en: { a: 1 }, fa: {}, ru: {} }), TypeError);
});

test('export sync check detects missing and drifted files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'giveaway-i18n-'));
  try {
    const missing = path.join(dir, 'missing.json');
    assert.match(validateMessagesExport(realCatalogs, missing)[0], /missing export file/);

    const drifted = path.join(dir, 'messages.json');
    fs.writeFileSync(drifted, JSON.stringify({ en: {}, fa: {}, ru: {} }), 'utf8');
    assert.match(
      validateMessagesExport(realCatalogs, drifted)[0],
      /out of sync/,
    );

    fs.writeFileSync(drifted, 'not json', 'utf8');
    const invalid = validateMessagesExport(realCatalogs, drifted);
    assert.match(invalid[0], /not valid JSON or out of sync/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
