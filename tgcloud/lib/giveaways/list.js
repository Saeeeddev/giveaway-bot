// My Giveaways paging (session S4; spec §8.3; F-05). Pure: no sdk.

import { LIMITS } from '../config.js';
import { t } from '../i18n/t.js';

const STATUS_KEYS = Object.freeze({
  running: 'mygiveaways.statusRunning',
  scheduled: 'mygiveaways.statusScheduled',
  draft: 'mygiveaways.statusDraft',
  finished: 'mygiveaways.statusFinished',
  cancelled: 'mygiveaways.statusCancelled',
  verifying: 'mygiveaways.statusRunning',
});

export function channelLabel(ch) {
  if (!ch) return '';
  if (ch.username) return `@${ch.username}`;
  return ch.title || String(ch.tgChatId ?? ch.id ?? '');
}

export function postUrl(channel, messageId) {
  if (!Number.isInteger(messageId)) return null;
  if (channel && channel.username) return `https://t.me/${channel.username}/${messageId}`;
  const raw = channel && channel.tgChatId != null ? String(channel.tgChatId).replace(/^-100/, '') : '1';
  return `https://t.me/c/${raw}/${messageId}`;
}

/**
 * Slice owner giveaways into a 5-per-page window (spec §7 R3).
 * @param {object[]} rows
 * @param {number} page 1-based
 * @param {number} [pageSize]
 */
export function pageMyGiveaways(rows, page, pageSize = LIMITS.MY_GIVEAWAYS_PAGE_SIZE) {
  const list = Array.isArray(rows) ? rows : [];
  const size = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : LIMITS.MY_GIVEAWAYS_PAGE_SIZE;
  const total = list.length;
  const pageCount = Math.max(1, Math.ceil(total / size) || 1);
  const requested = Number.parseInt(String(page), 10);
  const p = Number.isInteger(requested) && requested > 0 ? Math.min(requested, pageCount) : 1;
  const start = (p - 1) * size;
  return {
    page: p,
    pageCount,
    total,
    items: list.slice(start, start + size),
    hasPrev: p > 1,
    hasNext: p < pageCount && total > 0,
  };
}

export function giveawayListLabel(lang, row) {
  const statusKey = STATUS_KEYS[row.status] || STATUS_KEYS.draft;
  const n = Number.isInteger(row.participantsCount) ? row.participantsCount : 0;
  return t(lang, 'mygiveaways.item', {
    status: t(lang, statusKey),
    id: row.id,
    channel: channelLabel(row.channel),
    participants: t(lang, 'results.participants', { n }),
  });
}

export function viewFromGiveaway(row, channel) {
  if (!row) return null;
  const postMedia = row.postMedia && typeof row.postMedia === 'object' ? row.postMedia : {};
  return {
    ...row,
    giveawayId: row.id,
    channel: channel || row.channel || null,
    post:
      row.post ||
      {
        type: postMedia.type || 'text',
        file_id: postMedia.file_id,
        file_unique_id: postMedia.file_unique_id,
        text: row.postText,
        entities: row.postEntities,
      },
    postUrl: postUrl(channel || row.channel, row.publishedMessageId),
  };
}
