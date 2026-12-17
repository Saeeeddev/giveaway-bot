// Unit tests for tgcloud/lib/render/table.js (task 1.3; spec §7.1; QA §3 table
// row). Pure Node: no SDK imports.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  EMPTY_CELL_TEXT,
  RESULTS_TABLE_MAX_ROWS,
  tableCell,
  headerRow,
  tableRow,
  table,
  keyValueTable,
  winnersTable,
  resultsTable,
} from '../../../tgcloud/lib/render/table.js';

test('tableCell normalizes values and renders empty cells as an em dash', () => {
  assert.deepEqual(tableCell('Draft'), { text: 'Draft' });
  assert.deepEqual(tableCell(42), { text: '42' });
  assert.deepEqual(tableCell(null), { text: '—' });
  assert.deepEqual(tableCell(undefined), { text: '—' });
  assert.deepEqual(tableCell(''), { text: '—' });
  assert.equal(EMPTY_CELL_TEXT, '—');
});

test('tableCell passes rich-text objects through and can mark headers', () => {
  const rich = { type: 'bold', text: 'Title' };
  assert.deepEqual(tableCell(rich), rich);
  assert.deepEqual(tableCell('Key', { header: true }), { text: 'Key', is_header: true });
  assert.deepEqual(tableCell({ text: 'X' }, { header: true }), {
    text: 'X',
    is_header: true,
  });
  assert.deepEqual(tableCell({ text: 'X', is_header: false }, { header: true }), {
    text: 'X',
    is_header: false,
  });
});

test('headerRow marks every cell with is_header', () => {
  assert.deepEqual(headerRow(['Setting', 'Value']), [
    { text: 'Setting', is_header: true },
    { text: 'Value', is_header: true },
  ]);
  assert.throws(() => headerRow('nope'), TypeError);
});

test('tableRow converts empty values to the placeholder', () => {
  assert.deepEqual(tableRow(['Winners', null]), [
    { text: 'Winners' },
    { text: '—' },
  ]);
  assert.throws(() => tableRow('nope'), TypeError);
});

test('table defaults to striped, unbordered and not compact', () => {
  const block = table([
    ['Winners', '10'],
    ['Ends', '30.09 18:00'],
  ]);
  assert.equal(block.type, 'table');
  assert.equal(block.is_striped, true);
  assert.equal(block.is_bordered, false);
  assert.equal(block.is_compact, false);
  assert.equal(block.rows.length, 2);
  assert.deepEqual(block.rows[0], [{ text: 'Winners' }, { text: '10' }]);
});

test('table honours explicit styling flags and a header row', () => {
  const block = table([['a', 'b']], {
    striped: false,
    bordered: true,
    compact: true,
    header: ['Key', 'Value'],
  });
  assert.equal(block.is_striped, false);
  assert.equal(block.is_bordered, true);
  assert.equal(block.is_compact, true);
  assert.deepEqual(block.rows[0], [
    { text: 'Key', is_header: true },
    { text: 'Value', is_header: true },
  ]);
  assert.deepEqual(block.rows[1], [{ text: 'a' }, { text: 'b' }]);
});

test('table rejects malformed input', () => {
  assert.throws(() => table('nope'), TypeError);
  assert.throws(() => table([['ok'], 'nope']), TypeError);
});

test('keyValueTable builds two-column rows with header and em-dash values', () => {
  const block = keyValueTable(
    [
      ['Channel', '@demo'],
      ['Winners', 10],
      ['Join button', null],
    ],
    { header: ['Setting', 'Value'], compact: true },
  );
  assert.equal(block.type, 'table');
  assert.equal(block.is_striped, true);
  assert.equal(block.is_compact, true);
  assert.deepEqual(block.rows[0], [
    { text: 'Setting', is_header: true },
    { text: 'Value', is_header: true },
  ]);
  assert.deepEqual(block.rows[3], [{ text: 'Join button' }, { text: '—' }]);
});

test('keyValueTable rejects non-two-column rows and headers', () => {
  assert.throws(() => keyValueTable('nope'), TypeError);
  assert.throws(() => keyValueTable([['only one']]), TypeError);
  assert.throws(() => keyValueTable([['a', 'b', 'c']]), TypeError);
  assert.throws(() => keyValueTable([['a', 'b']], { header: ['only'] }), TypeError);
});

test('winnersTable truncates 1000 winners with a localized "+N more" row', () => {
  const rows = Array.from({ length: 1000 }, (_, i) => [i + 1, `winner${i + 1}`]);
  let received = null;
  const block = winnersTable(rows, {
    max: 20,
    moreText: (n) => {
      received = n;
      return `+${n} more`;
    },
    header: ['Rank', 'Winner'],
  });
  assert.equal(received, 980);
  assert.equal(block.rows.length, 22); // header + 20 data + "+980 more"
  assert.deepEqual(block.rows[0][0], { text: 'Rank', is_header: true });
  assert.deepEqual(block.rows[21], [{ text: '+980 more' }, { text: '' }]);
  assert.equal(block.is_striped, true);
});

test('winnersTable defaults to the results page cap and alias is exported', () => {
  assert.equal(RESULTS_TABLE_MAX_ROWS, 20);
  const rows = Array.from({ length: RESULTS_TABLE_MAX_ROWS + 1 }, (_, i) => [i + 1, `w${i}`]);
  const block = resultsTable(rows, { moreText: (n) => `+${n} more` });
  assert.equal(block.rows.length, RESULTS_TABLE_MAX_ROWS + 1);
  assert.deepEqual(block.rows.at(-1), [{ text: '+1 more' }, { text: '' }]);
});

test('winnersTable leaves short lists intact and validates options', () => {
  const rows = [[1, 'a'], [2, 'b']];
  const block = winnersTable(rows, { max: 20 });
  assert.equal(block.rows.length, 2);
  assert.deepEqual(block.rows[1], [{ text: '2' }, { text: 'b' }]);

  assert.throws(() => winnersTable('nope'), TypeError);
  assert.throws(() => winnersTable(rows, { max: 0 }), RangeError);
  assert.throws(() => winnersTable(rows, { max: 1.5 }), RangeError);
  assert.throws(
    () => winnersTable([[1, 'a'], [2, 'b']], { max: 1 }),
    TypeError,
  );
});
