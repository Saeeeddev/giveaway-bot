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
//   400 "message to edit not found" → { action: 'fresh' } (fresh-render signal)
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

function requireChatId(chatId) {
  if (typeof chatId !== 'string' && typeof chatId !== 'number') {
    throw new TypeError('chatId must be a string or number');
  }
  if (chatId === '') throw new TypeError('chatId must not be empty');
  return chatId;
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
  if (code === 400 && NOT_FOUND_RE.test(description)) {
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
    rich_message: { blocks: screen.blocks },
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
 * @param {{onBlocked?: (error: object) => void|Promise<void>}} [hooks]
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
    send(chatId, screen, options = {}) {
      return execute('sendRichMessage', buildRichMessageParams(screen, { chatId, ...options }));
    },

    /**
     * Edit an existing rich-message screen (R2: preferred over send-new).
     * @param {string|number} chatId
     * @param {number|string} messageId
     * @param {object} screen
     * @param {{replyMarkup?: object|null}} [options]
     */
    edit(chatId, messageId, screen, options = {}) {
      return execute(
        'editMessageText',
        buildRichMessageParams(screen, { chatId, messageId, ...options }),
      );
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
