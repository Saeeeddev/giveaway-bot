// tgcloud/lib/text/truncate.js — emoji-aware, bidi-safe truncation helpers.
//
// Contract: spec §3 (lib/text/truncate.js), QA §10 (mixed-language robustness:
// never split an emoji / grapheme cluster, safe cut points for bidi text).
// Pure module: NO sdk imports, NO npm packages, safe to import in pure Node.

const ZWJ = '\u200D';
const PDI = '\u2069';
const ISOLATE_OPENERS = new Set(['\u2066', '\u2067', '\u2068']); // LRI, RLI, FSI

const COMBINING_RE = /^[\p{M}\uFE0E\uFE0F\u20E3\u{1F3FB}-\u{1F3FF}]$/u;
const REGIONAL_RE = /^[\u{1F1E6}-\u{1F1FF}]$/u;

function isRegionalIndicator(grapheme) {
  return REGIONAL_RE.test(grapheme);
}

/**
 * Pure-JS grapheme fallback for runtimes without Intl.Segmenter. Handles
 * combining marks, variation selectors, keycap marks, emoji skin-tone
 * modifiers, ZWJ sequences and regional-indicator flag pairs.
 */
function fallbackGraphemes(text) {
  const cps = Array.from(text);
  const out = [];
  let i = 0;
  while (i < cps.length) {
    const first = cps[i];
    if (isRegionalIndicator(first) && i + 1 < cps.length && isRegionalIndicator(cps[i + 1])) {
      out.push(first + cps[i + 1]);
      i += 2;
      continue;
    }
    let cluster = first;
    i += 1;
    while (i < cps.length) {
      const next = cps[i];
      if (next === ZWJ) {
        cluster += next;
        i += 1;
        if (i < cps.length) {
          cluster += cps[i];
          i += 1;
        }
        continue;
      }
      if (COMBINING_RE.test(next)) {
        cluster += next;
        i += 1;
        continue;
      }
      break;
    }
    out.push(cluster);
  }
  return out;
}

/**
 * Split text into user-perceived characters (extended grapheme clusters).
 * Uses Intl.Segmenter when available and a pure-JS fallback otherwise.
 * Returns an empty array for non-strings / empty input.
 */
export function graphemes(text) {
  if (typeof text !== 'string' || text.length === 0) return [];
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const out = [];
    for (const part of segmenter.segment(text)) out.push(part.segment);
    return out;
  }
  return fallbackGraphemes(text);
}

/**
 * Number of user-perceived characters in text (emoji- and combining-aware).
 */
export function graphemeLength(text) {
  return graphemes(text).length;
}

/**
 * UTF-16 code-unit index of the safe cut point after at most `maxChars`
 * grapheme clusters. Never splits an emoji or combining sequence.
 */
export function safeCutPoint(text, maxChars) {
  if (typeof text !== 'string' || text.length === 0) return 0;
  const limit = Number.isFinite(maxChars) ? Math.floor(maxChars) : 0;
  if (limit <= 0) return 0;
  const parts = graphemes(text);
  if (limit >= parts.length) return text.length;
  let index = 0;
  for (let i = 0; i < limit; i += 1) index += parts[i].length;
  return index;
}

/**
 * Remove dangling joiners / whitespace and truncate before any unmatched
 * bidi-isolate opener so the cut result is well-formed in mixed RTL/LTR text.
 */
function cleanCutPrefix(parts) {
  // Cut before an unmatched bidi isolate opener (LRI/RLI/FSI without its PDI).
  const stack = [];
  for (let i = 0; i < parts.length; i += 1) {
    const g = parts[i];
    if (ISOLATE_OPENERS.has(g)) stack.push(i);
    else if (g === PDI && stack.length > 0) stack.pop();
  }
  let result = parts;
  if (stack.length > 0) result = parts.slice(0, stack[0]);

  // Strip dangling whitespace / joiners / soft hyphens / openers at the cut
  // (a ZWJ/ZWNJ can share a grapheme cluster with its base character).
  const TAIL_RE = /[\s\u200C\u200D\u00AD]+$/u;
  let text = result.join('');
  let previous;
  do {
    previous = text;
    text = text.replace(TAIL_RE, '');
  } while (text !== previous);
  return text;
}

/**
 * Truncate text to at most `maxChars` user-perceived characters (grapheme
 * clusters), appending a suffix (`…` by default) when shortened. The cut never
 * lands mid-emoji/mid-grapheme, avoids dangling joiners/whitespace, and drops
 * unclosed bidi isolates so mixed FA/Latin strings stay bidi-safe.
 *
 * @param {string} text
 * @param {number} maxChars maximum grapheme-cluster count of the result
 * @param {string|{ellipsis?: string}} [options] suffix string or options object
 * @returns {string}
 */
export function truncate(text, maxChars, options = '…') {
  if (typeof text !== 'string' || text.length === 0) return '';
  const limit = Number.isFinite(maxChars) ? Math.floor(maxChars) : 0;
  if (limit <= 0) return '';

  const parts = graphemes(text);
  if (parts.length <= limit) return text;

  const ellipsis =
    typeof options === 'string'
      ? options
      : options && typeof options.ellipsis === 'string'
        ? options.ellipsis
        : '…';
  const ellipsisParts = graphemes(ellipsis);
  const suffixParts = ellipsisParts.length <= limit ? ellipsisParts : [];
  const budget = limit - suffixParts.length;

  const cut = cleanCutPrefix(parts.slice(0, budget));
  return cut + suffixParts.join('');
}
