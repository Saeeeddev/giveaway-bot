// Unit tests for tgcloud/lib/render/details.js (task 1.3; spec §7.1; QA §3
// details row). Pure Node: no SDK imports.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  details,
  offDetails,
  allSettings,
} from '../../../tgcloud/lib/render/details.js';

const nested = Object.freeze([
  { type: 'table', is_striped: true, is_bordered: false, is_compact: false, rows: [] },
  { type: 'heading', text: 'Section', level: 2 },
]);

test('details builds a collapsed RichBlockDetails with nested blocks', () => {
  const block = details('All settings', nested);
  assert.equal(block.type, 'details');
  assert.equal(block.summary, 'All settings');
  assert.equal(block.is_open, false);
  assert.equal(block.blocks, nested);
});

test('details can build the explicitly expanded variant', () => {
  const block = details('All settings', nested, { isOpen: true });
  assert.equal(block.is_open, true);
  assert.deepEqual(block.blocks, nested);
});

test('Off (N) is collapsed and keeps its localized summary verbatim', () => {
  const block = offDetails('خاموش (۳)', nested);
  assert.equal(block.type, 'details');
  assert.equal(block.summary, 'خاموش (۳)');
  assert.equal(block.is_open, false);
  assert.deepEqual(block.blocks, nested);
});

test('allSettings ships collapsed by default and expands on request', () => {
  const collapsed = allSettings('Все настройки', nested);
  assert.equal(collapsed.summary, 'Все настройки');
  assert.equal(collapsed.is_open, false);

  const expanded = allSettings('Все настройки', nested, true);
  assert.equal(expanded.is_open, true);
});

test('details rejects malformed summaries and blocks', () => {
  assert.throws(() => details('', nested), TypeError);
  assert.throws(() => details(null, nested), TypeError);
  assert.throws(() => details('Summary', 'nope'), TypeError);
  assert.throws(() => details('Summary', [null]), TypeError);
  assert.throws(() => details('Summary', [{ text: 'no type' }]), TypeError);
  assert.deepEqual(details('Empty', []).blocks, []);
});
