// tgcloud/lib/render/details.js — RichBlockDetails builders (spec §7.1).
//
// Contract: spec §7.1 "lib/render/details.js — RichBlockDetails for
// collapsible sections (`Off (N)`, `All settings`) with summary + blocks +
// is_open." QA §3 details row: `Off (N)` and `All settings` produce a
// RichBlockDetails with the correct summary and is_open: false; the expanded
// variant carries the full nested blocks; labels are localized.
//
// Pure module: NO sdk imports, NO npm packages, no Telegram calls. Summary
// text is supplied by the caller already localized through t() — this module
// does not assemble "Off (N)" itself, because that word order is language
// specific (EN/FA/RU).

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireBlocks(blocks) {
  if (!Array.isArray(blocks)) {
    throw new TypeError('details blocks must be an array');
  }
  for (const block of blocks) {
    if (!isPlainObject(block) || typeof block.type !== 'string') {
      throw new TypeError('each details block must be an object with a type');
    }
  }
  return blocks;
}

/**
 * Build a collapsible RichBlockDetails block. Collapsed by default
 * (`is_open: false`) as every bot screen requires; pass `{ isOpen: true }`
 * only for an explicitly expanded variant.
 *
 * @param {string} summary already-localized summary label ("Off (3)", "All settings")
 * @param {Array<object>} blocks nested rich blocks shown when expanded
 * @param {{isOpen?: boolean}} [options]
 * @returns {{type: 'details', summary: string, blocks: Array<object>, is_open: boolean}}
 */
export function details(summary, blocks, options = {}) {
  if (typeof summary !== 'string' || summary.length === 0) {
    throw new TypeError('details summary must be a non-empty localized string');
  }
  const { isOpen = false } = options;
  return {
    type: 'details',
    summary,
    blocks: requireBlocks(blocks),
    is_open: Boolean(isOpen),
  };
}

/**
 * The collapsed `Off (N)` section (summary localized by the caller).
 * @param {string} summary e.g. t(lang, 'wiz.review.off', { n })
 * @param {Array<object>} blocks
 * @returns {object} RichBlockDetails with is_open: false
 */
export function offDetails(summary, blocks) {
  return details(summary, blocks, { isOpen: false });
}

/**
 * The `All settings` section on the Active Giveaway card (spec §8.4). Ships
 * collapsed; the expanded variant is `allSettings(summary, blocks, true)`.
 *
 * @param {string} summary localized "All settings"
 * @param {Array<object>} blocks
 * @param {boolean} [isOpen=false]
 * @returns {object} RichBlockDetails
 */
export function allSettings(summary, blocks, isOpen = false) {
  return details(summary, blocks, { isOpen });
}
