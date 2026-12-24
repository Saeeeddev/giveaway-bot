// tgcloud/lib/telegram/send.js — the single send/edit layer (spec §7.1 R1/R2;
// law L18; spec §15.1).
//
// Contract: every bot screen is `{ blocks, replyMarkup, meta }`; this module
// turns that screen spec into Bot API params and performs the one
// `sendRichMessage` / `editMessageText({ rich_message })` call. Handlers and
// tasks never call `api.send*` directly.
//
// Error policy (spec §15.1; R2):
//   429                          → return { action: 'retry', retryAfter }
//   403                          → return { action: 'blocked' } (+ onBlocked hook)
//   400 "message is not modified" → swallow: { ok: true, ignored: true }
//   400 "message to edit not found" / photo-message edit → { action: 'fresh' }
//   anything else                → rethrow
//
// This module deliberately imports NOTHING from `sdk`: the api client is
// dependency-injected (`createSendLayer(api)`), so the decision logic is pure
// and unit-testable without the platform (task 1.3 entry check). Errors are
// duck-typed on `.code` / `.description` / `.parameters`, matching BotApiError.

import { validateScreen } from '../render/screens/catalog.js';

/** Error actions surfaced to callers (spec §15.1; R2). */
export const SEND_ACTIONS = Object.freeze({
  RETRY: 'retry',
  BLOCKED: 'blocked',
  FRESH: 'fresh',
  IGNORE: 'ignore',
  RETHROW: 'rethrow',
});

const NOT_MODIFIED_RE = /message is not modified/i;
const NOT_FOUND_RE = /message to edit not found/i;
/** Photo/media messages cannot be editMessageText'd — send a fresh bubble. */
const CANNOT_EDIT_RE =
  /there is no text in the message to edit|message can't be edited|message is not a (?:text|rich) message|can't edit (?:this )?message/i;

/** Invisible placeholder when a keyboard-only fallback needs a non-empty text. */
export const KEYBOARD_ONLY_TEXT = '\u200b';

function requireChatId(chatId) {
  if (typeof chatId !== 'string' && typeof chatId !== 'number') {
    throw new TypeError('chatId must be a string or number');
  }
  if (chatId === '') throw new TypeError('chatId must not be empty');
  return chatId;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function looksLikeLocalFilename(value) {
  if (typeof value !== 'string' || value.length === 0) return true;
  if (/^https?:\/\//i.test(value) || value.startsWith('attach://')) return false;
  return value.includes('/') || /\.[A-Za-z0-9]{2,4}$/.test(value);
}

/**
 * Screen specs use a slightly looser shape than Bot API 10.2+ InputRichBlock.
 * Map at send time so unit tests keep asserting the screen spec.
 */
export function toInputRichText(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map((item) => toInputRichText(item));
  if (!isPlainObject(value)) return String(value);
  if (value.type === 'text') return toInputRichText(value.text);
  if (value.type === 'link') {
    return { type: 'url', text: toInputRichText(value.text), url: value.url };
  }
  const next = { ...value };
  if (Object.prototype.hasOwnProperty.call(next, 'text')) {
    next.text = toInputRichText(next.text);
  }
  return next;
}

function mapPhotoMedia(photo) {
  if (typeof photo === 'string') return photo;
  if (!isPlainObject(photo)) return null;
  if (typeof photo.media === 'string') return photo.media;
  if (typeof photo.file_id === 'string') return photo.file_id;
  return null;
}

/**
 * True when the screen is a banner photo plus an optional outside keyboard
 * (Main Menu). Those must go out as sendPhoto so Telegram overlays the
 * message time on the image, matching a normal photo post.
 *
 * @param {object} screen
 * @returns {string|null} file_id or https URL
 */
export function photoOnlyMedia(screen) {
  if (!screen || !Array.isArray(screen.blocks) || screen.blocks.length === 0) return null;
  let media = null;
  for (const block of screen.blocks) {
    if (!isPlainObject(block) || typeof block.type !== 'string') return null;
    if (block.type !== 'photo') return null;
    const next = mapPhotoMedia(block.photo);
    if (!next || looksLikeLocalFilename(next)) return null;
    if (media) return null;
    media = next;
  }
  return media;
}

/**
 * Largest photo size file_id from a Bot API Message (after sendPhoto).
 * @param {object} message
 * @returns {string|null}
 */
export function extractPhotoFileId(message) {
  const msg = isPlainObject(message) && isPlainObject(message.result) ? message.result : message;
  if (!isPlainObject(msg)) return null;
  const photos = msg.photo;
  if (!Array.isArray(photos) || photos.length === 0) return null;
  const last = photos[photos.length - 1];
  return last && typeof last.file_id === 'string' && last.file_id.length > 0 ? last.file_id : null;
}

/**
 * Drop photo blocks so a fallback send is keyboard-only (no empty caption
 * strip under a rich-message photo).
 * @param {object} screen
 * @returns {object}
 */
export function withoutPhotoBlocks(screen) {
  const blocks = Array.isArray(screen.blocks)
    ? screen.blocks.filter((block) => !(isPlainObject(block) && block.type === 'photo'))
    : [];
  return {
    ...screen,
    blocks: blocks.length > 0 ? blocks : [{ type: 'paragraph', text: KEYBOARD_ONLY_TEXT }],
  };
}

export function toInputRichBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  const out = [];
  for (const block of blocks) {
    if (!isPlainObject(block) || typeof block.type !== 'string') continue;
    if (block.type === 'photo' || block.type === 'video' || block.type === 'animation' || block.type === 'document') {
      const inner = block[block.type];
      const media = mapPhotoMedia(inner);
      if (!media || looksLikeLocalFilename(media)) continue;
      const mapped = isPlainObject(inner) && inner.type === block.type
        ? { ...inner, media }
        : { type: block.type, media };
      out.push({ type: block.type, [block.type]: mapped });
      continue;
    }
    if (block.type === 'heading') {
      const size = Number.isInteger(block.size) ? block.size : block.level;
      out.push({
        type: 'heading',
        text: toInputRichText(block.text),
        size: Number.isInteger(size) ? size : 1,
      });
      continue;
    }
    if (block.type === 'paragraph' || block.type === 'footer' || block.type === 'pre') {
      out.push({ ...block, text: toInputRichText(block.text) });
      continue;
    }
    if (block.type === 'blockquote') {
      const nested = Array.isArray(block.blocks)
        ? toInputRichBlocks(block.blocks)
        : [{ type: 'paragraph', text: toInputRichText(block.text) }];
      out.push({ type: 'blockquote', blocks: nested });
      continue;
    }
    if (block.type === 'table') {
      const cells = block.cells ?? block.rows ?? [];
      const mapped = cells.map((row) =>
        Array.isArray(row)
          ? row.map((cell) => {
              if (!isPlainObject(cell)) return { text: toInputRichText(cell) };
              const next = { ...cell, text: toInputRichText(cell.text) };
              return next;
            })
          : row,
      );
      const { rows: _rows, ...rest } = block;
      void _rows;
      out.push({ ...rest, type: 'table', cells: mapped });
      continue;
    }
    if (block.type === 'buttons') {
      const rows = Array.isArray(block.rows)
        ? block.rows
        : Array.isArray(block.buttons)
          ? [block.buttons]
          : [];
      for (const row of rows) {
        if (!Array.isArray(row) || row.length === 0) continue;
        const mapped = {
          type: 'buttons',
          buttons: row.map((button) => {
            if (!isPlainObject(button)) return button;
            return { ...button, text: toInputRichText(button.text) };
          }),
        };
        // TDLib: a null align shows the buttons full-width. Use that for a
        // lone button on its own row; keep multi-button rows centered.
        if (row.length !== 1) mapped.align = block.align ?? 'center';
        out.push(mapped);
      }
      continue;
    }
    if (block.type === 'details') {
      out.push({
        ...block,
        summary: toInputRichText(block.summary),
        blocks: toInputRichBlocks(block.blocks ?? []),
      });
      continue;
    }
    out.push(block);
  }
  return out;
}

/**
 * Classify a BotApiError-shaped failure into the send layer's action.
 * Pure and platform-free.
 *
 * @param {{code?: number, description?: string, parameters?: object}} error
 * @returns {{action: 'retry', retryAfter: number, error: object}
 *   | {action: 'blocked', error: object}
 *   | {action: 'fresh', error: object}
 *   | {action: 'ignore', error: object}
 *   | {action: 'rethrow', error: object}}
 */
export function classifyApiError(error) {
  const code = error && typeof error === 'object' ? error.code : undefined;
  const description = error && typeof error === 'object' ? String(error.description ?? '') : '';
  const parameters = error && typeof error === 'object' ? error.parameters : undefined;

  if (code === 429) {
    const raw = parameters && typeof parameters === 'object' ? parameters.retry_after : undefined;
    const retryAfter =
      typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.ceil(raw) : 1;
    return { action: SEND_ACTIONS.RETRY, retryAfter, error };
  }
  if (code === 403) {
    return { action: SEND_ACTIONS.BLOCKED, error };
  }
  if (code === 400 && NOT_MODIFIED_RE.test(description)) {
    return { action: SEND_ACTIONS.IGNORE, error };
  }
  if (
    code === 400 &&
    (NOT_FOUND_RE.test(description) || CANNOT_EDIT_RE.test(description))
  ) {
    return { action: SEND_ACTIONS.FRESH, error };
  }
  return { action: SEND_ACTIONS.RETHROW, error };
}

/**
 * Build the Bot API params for a screen (R1). Validates the screen spec first
 * (shape, inside/outside separation, callback budget, 64 KB guard).
 *
 * @param {object} screen `{ blocks, replyMarkup, meta }`
 * @param {{chatId: string|number, messageId?: number|string, replyMarkup?: object|null}} options
 * @returns {object} params for sendRichMessage / editMessageText
 */
export function buildRichMessageParams(screen, options = {}) {
  validateScreen(screen);
  const chatId = requireChatId(options.chatId);
  const params = {
    chat_id: chatId,
    rich_message: { blocks: toInputRichBlocks(screen.blocks) },
  };

  const replyMarkup =
    options.replyMarkup === undefined ? screen.replyMarkup : options.replyMarkup;
  if (replyMarkup !== null && replyMarkup !== undefined) {
    params.reply_markup = replyMarkup;
  }

  if (options.messageId !== undefined && options.messageId !== null) {
    if (typeof options.messageId !== 'number' && typeof options.messageId !== 'string') {
      throw new TypeError('messageId must be a number or string');
    }
    params.message_id = options.messageId;
  }

  if (options.replyToMessageId !== undefined && options.replyToMessageId !== null) {
    params.reply_to_message_id = options.replyToMessageId;
  }

  return params;
}

/**
 * Create a send layer bound to an api client (the platform api object is
 * injected by the handler/task boundary). Tests inject a fake client.
 *
 * @param {object} apiClient object exposing sendRichMessage / editMessageText /
 *   editMessageReplyMarkup
 * @param {{onBlocked?: (error: object) => void|Promise<void>, onSentPhoto?: (fileId: string) => void|Promise<void>}} [hooks]
 */
export function createSendLayer(apiClient, hooks = {}) {
  if (!apiClient || typeof apiClient !== 'object') {
    throw new TypeError('createSendLayer expects an api client object');
  }

  async function execute(method, params) {
    if (typeof apiClient[method] !== 'function') {
      throw new TypeError(`api client is missing ${method}()`);
    }
    try {
      const result = await apiClient[method](params);
      return { ok: true, result };
    } catch (error) {
      const outcome = classifyApiError(error);
      switch (outcome.action) {
        case SEND_ACTIONS.IGNORE:
          return { ok: true, ignored: true, error };
        case SEND_ACTIONS.RETRY:
          return {
            ok: false,
            action: SEND_ACTIONS.RETRY,
            retryAfter: outcome.retryAfter,
            error,
          };
        case SEND_ACTIONS.BLOCKED:
          if (typeof hooks.onBlocked === 'function') {
            await hooks.onBlocked(error);
          }
          return { ok: false, action: SEND_ACTIONS.BLOCKED, error };
        case SEND_ACTIONS.FRESH:
          return { ok: false, action: SEND_ACTIONS.FRESH, error };
        default:
          throw error;
      }
    }
  }

  return {
    /**
     * Send one rich-message screen.
     * @param {string|number} chatId
     * @param {object} screen
     * @param {{replyMarkup?: object|null}} [options]
     */
    async send(chatId, screen, options = {}) {
      const replyMarkup =
        options.replyMarkup === undefined ? screen.replyMarkup : options.replyMarkup;
      const photo = photoOnlyMedia(screen);
      if (photo && typeof apiClient.sendPhoto === 'function') {
        const params = { chat_id: requireChatId(chatId), photo };
        if (replyMarkup !== null && replyMarkup !== undefined) {
          params.reply_markup = replyMarkup;
        }
        if (options.replyToMessageId !== undefined && options.replyToMessageId !== null) {
          params.reply_to_message_id = options.replyToMessageId;
        }
        try {
          const sent = await execute('sendPhoto', params);
          if (sent.ok) {
            if (typeof hooks.onSentPhoto === 'function') {
              const fileId = extractPhotoFileId(sent.result);
              if (fileId) await hooks.onSentPhoto(fileId);
            }
            return { ...sent, via: 'sendPhoto' };
          }
          if (sent.action === SEND_ACTIONS.RETRY || sent.action === SEND_ACTIONS.BLOCKED) {
            return sent;
          }
        } catch (error) {
          if (error && error.code === 429) throw error;
          // Photo URL/file_id rejected — send the keyboard without a rich photo
          // card (that card is what draws a fake "caption" time strip).
        }
      }

      const payload = photo ? withoutPhotoBlocks(screen) : screen;
      try {
        return await execute(
          'sendRichMessage',
          buildRichMessageParams(payload, { chatId, ...options }),
        );
      } catch (error) {
        if (error && error.code === 400) {
          const mediaBlock = (payload.blocks || []).find(
            (block) =>
              isPlainObject(block) &&
              (block.type === 'photo' || block.type === 'video' || block.type === 'animation' || block.type === 'document'),
          );
          const paraBlock = (payload.blocks || []).find(
            (block) => isPlainObject(block) && typeof block.text === 'string' && block.text !== KEYBOARD_ONLY_TEXT,
          );
          const text = (payload.blocks || [])
            .map((block) => (typeof block.text === 'string' ? block.text : ''))
            .filter((value) => value && value !== KEYBOARD_ONLY_TEXT)
            .join('\n') || KEYBOARD_ONLY_TEXT;
          const mediaMethod = mediaBlock
            ? {
                photo: 'sendPhoto',
                video: 'sendVideo',
                animation: 'sendAnimation',
                document: 'sendDocument',
              }[mediaBlock.type]
            : null;
          const mediaId = mediaBlock ? mapPhotoMedia(mediaBlock[mediaBlock.type]) : null;
          try {
            if (mediaMethod && mediaId && typeof apiClient[mediaMethod] === 'function') {
              const params = { chat_id: chatId, [mediaBlock.type]: mediaId };
              if (text && text !== KEYBOARD_ONLY_TEXT) {
                params.caption = text;
                if (paraBlock && Array.isArray(paraBlock.entities) && paraBlock.entities.length > 0) {
                  params.caption_entities = paraBlock.entities;
                }
              }
              if (replyMarkup !== null && replyMarkup !== undefined) {
                params.reply_markup = replyMarkup;
              }
              if (options.replyToMessageId !== undefined && options.replyToMessageId !== null) {
                params.reply_to_message_id = options.replyToMessageId;
              }
              const result = await apiClient[mediaMethod](params);
              return { ok: true, result, fallback: mediaMethod };
            }
            if (typeof apiClient.sendMessage === 'function') {
              const params = { chat_id: chatId, text };
              if (paraBlock && Array.isArray(paraBlock.entities) && paraBlock.entities.length > 0) {
                params.entities = paraBlock.entities;
              }
              if (replyMarkup !== null && replyMarkup !== undefined) {
                params.reply_markup = replyMarkup;
              }
              if (options.replyToMessageId !== undefined && options.replyToMessageId !== null) {
                params.reply_to_message_id = options.replyToMessageId;
              }
              const result = await apiClient.sendMessage(params);
              return { ok: true, result, fallback: 'sendMessage' };
            }
          } catch {
            throw error;
          }
        }
        throw error;
      }
    },

    /**
     * Edit an existing rich-message screen (R2: preferred over send-new).
     * @param {string|number} chatId
     * @param {number|string} messageId
     * @param {object} screen
     * @param {{replyMarkup?: object|null}} [options]
     */
    async edit(chatId, messageId, screen, options = {}) {
      // A photo post cannot become a rich screen in place, and a rich screen
      // cannot become sendPhoto in place. Always send a fresh banner.
      if (photoOnlyMedia(screen)) {
        return { ok: false, action: SEND_ACTIONS.FRESH };
      }
      try {
        return await execute(
          'editMessageText',
          buildRichMessageParams(screen, { chatId, messageId, ...options }),
        );
      } catch (error) {
        if (error && error.code === 400 && !NOT_MODIFIED_RE.test(String(error.description ?? ''))) {
          return { ok: false, action: SEND_ACTIONS.FRESH, error };
        }
        throw error;
      }
    },

    /**
     * Replace only the outside-box keyboard (outside-box taps).
     * @param {string|number} chatId
     * @param {number|string} messageId
     * @param {object} replyMarkup InlineKeyboardMarkup
     */
    editReplyMarkup(chatId, messageId, replyMarkup) {
      requireChatId(chatId);
      if (typeof messageId !== 'number' && typeof messageId !== 'string') {
        throw new TypeError('messageId must be a number or string');
      }
      if (!replyMarkup || !Array.isArray(replyMarkup.inline_keyboard)) {
        throw new TypeError('replyMarkup must be an InlineKeyboardMarkup');
      }
      return execute('editMessageReplyMarkup', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: replyMarkup,
      });
    },
  };
}

/**
 * One-shot send helper (convenience for tasks; handlers should keep a bound
 * layer).
 */
export function send(apiClient, chatId, screen, options = {}) {
  const { onBlocked, ...sendOptions } = options;
  return createSendLayer(apiClient, { onBlocked }).send(chatId, screen, sendOptions);
}

/**
 * One-shot edit helper (R2).
 */
export function edit(apiClient, chatId, messageId, screen, options = {}) {
  const { onBlocked, ...editOptions } = options;
  return createSendLayer(apiClient, { onBlocked }).edit(chatId, messageId, screen, editOptions);
}
