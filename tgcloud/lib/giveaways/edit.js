// Optimistic-lock owner edits + in-place channel post (session S4; spec §8.5).
// Pure: no sdk.

import { validateEdit } from './validate.js';
import { planChannelPost } from './publish.js';
import { t } from '../i18n/t.js';

export function planOptimisticEdit(current, patch) {
  const result = validateEdit(current, patch);
  if (result.update && result.update.set) {
    const { nowUnix: _now, ...set } = result.update.set;
    void _now;
    result.update = { ...result.update, set };
  }
  return result;
}

export function applyEditRows(rowsAffected) {
  if (rowsAffected === 0) return { ok: false, conflict: true };
  return { ok: true, conflict: false };
}

/**
 * In-place channel-post edit payload (feature: text, picture, button change
 * in the channel). Falls back to a fresh send only when messageId is missing.
 */
export function planInPlaceChannelEdit(giveaway, channel, { botUsername, cancelled, lang } = {}) {
  const base = planChannelPost(giveaway, channel, { botUsername });
  const notice =
    cancelled && lang ? `\n\n${t(lang, 'post.cancelled')}` : cancelled ? '\n\nCancelled' : '';
  const blocks = notice
    ? base.blocks.map((block) => {
        if (block.type === 'paragraph' || block.type === 'text') {
          return { ...block, text: `${block.text || ''}${notice}` };
        }
        return block;
      })
    : base.blocks;
  const hasParagraph = blocks.some((b) => b.type === 'paragraph' || b.type === 'text');
  const withNotice =
    notice && !hasParagraph ? [...blocks, { type: 'paragraph', text: notice.trim() }] : blocks;
  return {
    chatId: base.chatId,
    blocks: withNotice,
    replyMarkup: cancelled ? { inline_keyboard: [] } : base.replyMarkup,
    joinUrl: base.joinUrl,
    messageId: giveaway.publishedMessageId ?? null,
    inPlace: Number.isInteger(giveaway.publishedMessageId),
  };
}

export function isBotLostAdminError(error) {
  if (!error || typeof error !== 'object') return false;
  const code = error.code;
  const description = String(error.description || error.message || '').toLowerCase();
  if (code !== 400 && code !== 403) return false;
  return /not (a )?member|kicked|not enough rights|chat not found|bot is not|administrator/.test(
    description,
  );
}
