// tgcloud/lib/render/table.js — RichBlockTable builders (spec §7.1).
//
// Contract: spec §7.1 "lib/render/table.js — RichBlockTable builder with
// is_striped: true (the 'alternating shading' the feature file requires),
// is_bordered, is_compact, header row via RichBlockTableCell.is_header."
// QA §3 table row: two-column key-value rows, empty value cells render "—",
// a 1000-winner results table truncates with "+N more" (R3).
//
// Pure module: NO sdk imports, NO npm packages, no Telegram calls. A table is
// a plain block object; screens stay pure functions returning screen specs.
//
// Shape (documented contract for lib/render and the screen catalog):
//   { type: 'table', is_striped, is_bordered, is_compact, rows: [[cell, …]] }
//   cell = { text, is_header? } | { text: <rich text parts>, is_header? }
// Every user-visible string arrives already localized from the caller (t());
// this module never invents copy.

/** Placeholder for an empty value cell (QA §3 table row). */
export const EMPTY_CELL_TEXT = '—';

/** Default maximum data rows in a results/winners table before "+N more". */
export const RESULTS_TABLE_MAX_ROWS = 20;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeCell(value, { header = false } = {}) {
  if (isPlainObject(value)) {
    const cell = { ...value };
    if (header && cell.is_header === undefined) cell.is_header = true;
    return cell;
  }
  const empty = value === null || value === undefined || value === '';
  const cell = { text: empty ? EMPTY_CELL_TEXT : String(value) };
  if (header) cell.is_header = true;
  return cell;
}

function normalizeRow(row, { header = false } = {}) {
  if (!Array.isArray(row)) {
    throw new TypeError('table rows must be arrays of cells');
  }
  return row.map((cell) => normalizeCell(cell, { header }));
}

/**
 * Build a single table cell. Empty/null values become the "—" placeholder;
 * rich-text objects pass through unchanged.
 *
 * @param {string|number|null|undefined|object} value
 * @param {{header?: boolean}} [options]
 * @returns {{text: string}|object}
 */
export function tableCell(value, options = {}) {
  return normalizeCell(value, options);
}

/**
 * Build a header row: every cell carries `is_header: true` (spec §7.1).
 *
 * @param {Array<string|number|object>} labels
 * @returns {Array<object>}
 */
export function headerRow(labels) {
  if (!Array.isArray(labels)) {
    throw new TypeError('headerRow expects an array of labels');
  }
  return labels.map((label) => normalizeCell(label, { header: true }));
}

/**
 * Build a body row. Empty values become "—".
 *
 * @param {Array<string|number|null|undefined|object>} values
 * @returns {Array<object>}
 */
export function tableRow(values) {
  return normalizeRow(values);
}

/**
 * Build a RichBlockTable block (spec §7.1). `is_striped` defaults to true —
 * the alternating shading the feature file requires; `is_bordered` and
 * `is_compact` are opt-in.
 *
 * @param {Array<Array<string|number|null|undefined|object>>} rows
 * @param {{striped?: boolean, bordered?: boolean, compact?: boolean, header?: Array}} [options]
 * @returns {{type: 'table', is_striped: boolean, is_bordered: boolean, is_compact: boolean, rows: Array<Array<object>>}}
 */
export function table(rows, options = {}) {
  if (!Array.isArray(rows)) {
    throw new TypeError('table expects an array of rows');
  }
  const { striped = true, bordered = false, compact = false, header } = options;
  const body = rows.map((row) => normalizeRow(row));
  const allRows = Array.isArray(header) ? [headerRow(header), ...body] : body;
  return {
    type: 'table',
    is_striped: Boolean(striped),
    is_bordered: Boolean(bordered),
    is_compact: Boolean(compact),
    rows: allRows,
  };
}

/**
 * Two-column key-value table used by Draft / Active Giveaway / Edit summaries
 * (spec §7.1; QA §3 table row). Every row must have exactly two cells; an
 * empty value renders as "—".
 *
 * @param {Array<[string|number|null|undefined|object, string|number|null|undefined|object]>} rows
 * @param {{header?: [string, string], striped?: boolean, bordered?: boolean, compact?: boolean}} [options]
 * @returns {object} RichBlockTable
 */
export function keyValueTable(rows, options = {}) {
  if (!Array.isArray(rows)) {
    throw new TypeError('keyValueTable expects an array of [key, value] rows');
  }
  const { header, ...tableOptions } = options;
  if (header !== undefined) {
    if (!Array.isArray(header) || header.length !== 2) {
      throw new TypeError('keyValueTable header must have exactly two labels');
    }
  }
  const body = rows.map((row) => {
    if (!Array.isArray(row) || row.length !== 2) {
      throw new TypeError('keyValueTable rows must have exactly two cells');
    }
    return normalizeRow(row);
  });
  return table(body, { ...tableOptions, ...(header ? { header } : {}) });
}

/**
 * Results/winners table (spec §9.7; QA §3 table row). Rows beyond `max` are
 * collapsed into a final "+N more" row. The caller supplies the localized
 * `moreText` callback (e.g. t(lang, 'results.more', { n })) — no copy lives
 * here.
 *
 * @param {Array<Array<object|string|number>>} rows
 * @param {{max?: number, moreText?: (n: number) => string, header?: Array, striped?: boolean, bordered?: boolean, compact?: boolean}} [options]
 * @returns {object} RichBlockTable
 */
export function winnersTable(rows, options = {}) {
  if (!Array.isArray(rows)) {
    throw new TypeError('winnersTable expects an array of rows');
  }
  const {
    max = RESULTS_TABLE_MAX_ROWS,
    moreText,
    header,
    ...tableOptions
  } = options;
  if (!Number.isInteger(max) || max < 1) {
    throw new RangeError('winnersTable max must be a positive integer');
  }

  const body = rows.slice(0, max).map((row) => normalizeRow(row));
  if (rows.length > max) {
    if (typeof moreText !== 'function') {
      throw new TypeError('winnersTable moreText callback is required when truncating');
    }
    const remaining = rows.length - max;
    const width = Array.isArray(header)
      ? header.length
      : Array.isArray(rows[0])
        ? rows[0].length
        : 1;
    const moreRow = [{ text: String(moreText(remaining)) }];
    for (let i = 1; i < width; i += 1) moreRow.push({ text: '' });
    body.push(moreRow);
  }

  return table(body, { ...tableOptions, ...(header ? { header } : {}) });
}

/** Alias used by results screens (spec §9.7). */
export const resultsTable = winnersTable;
