// tgcloud/lib/render/banner.js — RichBlockPhoto banner + section headings
// (spec §7.1, §7.2; feature §3).
//
// Contract: spec §7.1 "lib/render/banner.js — RichBlockPhoto for the banner
// image (startbanner.jpg) at top of the Main Menu, plus section headings."
// The banner file_id is a config placeholder until task 11.1 uploads the real
// asset; bannerBlock() returns null while it is unset so screens can omit the
// photo block gracefully (the rest of the menu still renders).
//
// Pure module: NO sdk imports, NO npm packages, no Telegram calls. Heading
// text arrives already localized from the caller (t()).

import { BANNER } from '../config.js';
import { customEmoji, text } from './markup.js';

function requireString(value, name) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${name} must be a non-empty string`);
  }
  return value;
}

/**
 * Build a RichBlockPhoto block for an uploaded Telegram file_id.
 *
 * @param {string} fileId Telegram file_id (config.BANNER.FILE_ID in production)
 * @param {{caption?: string}} [options]
 * @returns {{type: 'photo', photo: {file_id: string}, caption?: string}}
 */
export function photoBlock(fileId, options = {}) {
  requireString(fileId, 'photoBlock fileId');
  const block = { type: 'photo', photo: { file_id: fileId } };
  if (options.caption !== undefined) {
    block.caption = requireString(options.caption, 'photoBlock caption');
  }
  return block;
}

/**
 * Main Menu banner block (feature §3 `startbanner.jpg`). Returns null while
 * config.BANNER.FILE_ID is still the task-11.1 placeholder.
 *
 * @param {string|null} [fileId]
 * @param {{caption?: string}} [options]
 * @returns {object|null}
 */
export function bannerBlock(fileId = BANNER.FILE_ID, options = {}) {
  if (fileId === null || fileId === undefined || fileId === '') return null;
  return photoBlock(fileId, options);
}

/**
 * Section heading block (spec §7.2 headings under the banner).
 *
 * @param {string} label already-localized heading text
 * @param {{level?: number, emoji?: string, emojiFallback?: string}} [options]
 *   1 = screen title, 2 = section. `emoji` is a config.EMOJI slot (tgiosicons).
 * @returns {{type: 'heading', text: string|Array<object>, level: number}}
 */
export function headingBlock(label, options = {}) {
  requireString(label, 'headingBlock label');
  const { level = 1, emoji, emojiFallback = '🎁' } = options;
  if (!Number.isInteger(level) || level < 1 || level > 6) {
    throw new RangeError('headingBlock level must be an integer in [1, 6]');
  }
  const headingText = emoji
    ? [customEmoji(emoji, emojiFallback), text(` ${label}`)]
    : label;
  return { type: 'heading', text: headingText, level };
}

/**
 * Secondary section heading (level 2) used inside screens.
 * @param {string} label
 * @returns {{type: 'heading', text: string, level: number}}
 */
export function sectionHeading(label) {
  return headingBlock(label, { level: 2 });
}

/** Alias used by screen code that thinks in blocks. */
export const bannerPhotoBlock = bannerBlock;
