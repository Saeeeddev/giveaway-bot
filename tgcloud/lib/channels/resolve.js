// tgcloud/lib/channels/resolve.js — parseChannelRef → Telegram chat resolution
// decisions (session S1; spec §6.4, L10). Pure Node: api client is injected.
//
// Per input kind the plan names getChat / getChatMember. Bot-not-admin or
// missing post/send rights → errorKey so the wizard re-asks.

import { parseChannelRef } from '../text/parse.js';
import { ADMIN_REASONS, adminCheck, adminErrorKey, schemaChatType } from './adminCheck.js';

export const RESOLVE_CALLS = Object.freeze({
  GET_CHAT: 'getChat',
  GET_CHAT_MEMBER: 'getChatMember',
});

/**
 * Convert a t.me/c/<internalId> private-post link into a -100… chat id.
 * @param {string} internalId
 * @returns {number|null}
 */
export function internalIdToChatId(internalId) {
  if (typeof internalId !== 'string' || !/^\d+$/.test(internalId)) return null;
  const value = Number(`-100${internalId}`);
  return Number.isSafeInteger(value) ? value : null;
}

function usernameFromPublicLink(url) {
  const match = /(?:t\.me|telegram\.me|telegram\.dog)\/([A-Za-z][A-Za-z0-9_]{0,31})(?:\/|$)/i.exec(
    url,
  );
  if (!match) return null;
  const name = match[1];
  if (name === 'c' || name === 'joinchat') return null;
  return name;
}

function inviteLinkFromParsed(url) {
  if (/\/\+[A-Za-z0-9_-]+/.test(url) || /joinchat\//i.test(url)) return url;
  return null;
}

function privateInternalFromLink(url) {
  const match = /\/c\/(\d+)/.exec(url);
  return match ? match[1] : null;
}

/**
 * Decide which API calls to make for a parsed channel ref (no I/O).
 *
 * @param {{ kind: string|null, value: any, errorKey: string|null }} parsed
 * @returns {{ ok: boolean, errorKey?: string, chatRef?: string|number, calls: string[], kind: string|null }}
 */
export function planResolve(parsed) {
  if (!parsed || parsed.errorKey || !parsed.kind) {
    return {
      ok: false,
      errorKey: parsed && parsed.errorKey ? parsed.errorKey : 'wiz.step1.errRef',
      calls: [],
      kind: parsed ? parsed.kind : null,
    };
  }
  switch (parsed.kind) {
    case 'username':
      return {
        ok: true,
        kind: parsed.kind,
        chatRef: `@${parsed.value}`,
        calls: [RESOLVE_CALLS.GET_CHAT, RESOLVE_CALLS.GET_CHAT_MEMBER],
      };
    case 'tg_id':
      return {
        ok: true,
        kind: parsed.kind,
        chatRef: parsed.value,
        calls: [RESOLVE_CALLS.GET_CHAT, RESOLVE_CALLS.GET_CHAT_MEMBER],
      };
    case 'forward_payload':
      return {
        ok: true,
        kind: parsed.kind,
        chatRef: parsed.value.tgChatId,
        calls: [RESOLVE_CALLS.GET_CHAT, RESOLVE_CALLS.GET_CHAT_MEMBER],
      };
    case 'link': {
      const invite = inviteLinkFromParsed(parsed.value);
      if (invite) {
        return {
          ok: true,
          kind: parsed.kind,
          chatRef: invite,
          calls: [RESOLVE_CALLS.GET_CHAT, RESOLVE_CALLS.GET_CHAT_MEMBER],
        };
      }
      const internal = privateInternalFromLink(parsed.value);
      if (internal) {
        const chatId = internalIdToChatId(internal);
        if (chatId == null) {
          return { ok: false, errorKey: 'wiz.step1.errRef', calls: [], kind: parsed.kind };
        }
        return {
          ok: true,
          kind: parsed.kind,
          chatRef: chatId,
          calls: [RESOLVE_CALLS.GET_CHAT, RESOLVE_CALLS.GET_CHAT_MEMBER],
        };
      }
      const username = usernameFromPublicLink(parsed.value);
      if (username) {
        return {
          ok: true,
          kind: parsed.kind,
          chatRef: `@${username}`,
          calls: [RESOLVE_CALLS.GET_CHAT, RESOLVE_CALLS.GET_CHAT_MEMBER],
        };
      }
      return { ok: false, errorKey: 'wiz.step1.errRef', calls: [], kind: parsed.kind };
    }
    default:
      return { ok: false, errorKey: 'wiz.step1.errRef', calls: [], kind: parsed.kind };
  }
}

/**
 * Upsert shapes for `channels` + `user_channels` after a successful resolve.
 *
 * @param {{ tgChatId: number, username?: string|null, title: string, type: string, isBotAdmin: boolean, lastVerifiedAt: number }} channel
 * @param {{ userId: number, role?: string }} link
 */
export function planChannelStore(channel, link) {
  return {
    channels: {
      table: 'channels',
      conflictTarget: 'tgChatId',
      insert: {
        tgChatId: channel.tgChatId,
        username: channel.username ?? null,
        title: channel.title,
        type: channel.type,
        isBotAdmin: Boolean(channel.isBotAdmin),
        lastVerifiedAt: channel.lastVerifiedAt,
      },
      update: {
        username: channel.username ?? null,
        title: channel.title,
        type: channel.type,
        isBotAdmin: Boolean(channel.isBotAdmin),
        lastVerifiedAt: channel.lastVerifiedAt,
      },
    },
    userChannels: {
      table: 'user_channels',
      unique: 'uq_user_channel',
      insert: {
        userId: link.userId,
        channelId: link.channelId ?? null, // filled after channels upsert returns id
        role: link.role ?? 'admin',
      },
    },
  };
}

function requireApi(api) {
  if (api === null || typeof api !== 'object') {
    throw new TypeError('resolve api adapter is required');
  }
  for (const method of ['getChat', 'getChatMember']) {
    if (typeof api[method] !== 'function') {
      throw new TypeError(`resolve api adapter is missing ${method}()`);
    }
  }
  return api;
}

function apiErrorInfo(error) {
  if (!error || typeof error !== 'object') {
    return { code: null, description: error == null ? null : String(error) };
  }
  return {
    code: Number.isInteger(error.code) ? error.code : null,
    description:
      typeof error.description === 'string'
        ? error.description
        : typeof error.message === 'string'
          ? error.message
          : null,
    method: typeof error.method === 'string' ? error.method : null,
  };
}

/**
 * Resolve a wizard step-1 input to a chat the bot can post in.
 * Returns `{ ok: true, chat, admin, store }` or `{ ok: false, errorKey }`.
 *
 * @param {string|object} input parseChannelRef input
 * @param {{ getChat: Function, getChatMember: Function }} api
 * @param {{ botId: number, userId: number, nowUnix: number, memberRole?: Function }} ctx
 */
export async function resolveChannel(input, api, ctx) {
  const parsed = parseChannelRef(typeof input === 'number' ? String(input) : input);
  const plan = planResolve(parsed);
  if (!plan.ok) return { ok: false, errorKey: plan.errorKey, plan, parsed };

  const client = requireApi(api);
  if (!ctx || !Number.isFinite(ctx.botId) || !Number.isInteger(ctx.nowUnix)) {
    throw new TypeError('resolveChannel expects botId and nowUnix');
  }

  let chat;
  try {
    chat = await client.getChat({ chat_id: plan.chatRef });
  } catch (error) {
    return {
      ok: false,
      errorKey: 'wiz.step1.errRef',
      reason: 'api_get_chat_failed',
      apiError: apiErrorInfo(error),
      plan,
      parsed,
    };
  }
  if (!chat || typeof chat !== 'object' || !Number.isFinite(chat.id)) {
    return { ok: false, errorKey: 'wiz.step1.errRef', plan, parsed };
  }

  let member;
  try {
    member = await client.getChatMember({ chat_id: chat.id, user_id: ctx.botId });
  } catch (error) {
    return {
      ok: false,
      errorKey: adminErrorKey({ ok: false, reason: ADMIN_REASONS.UNVERIFIABLE }),
      reason: ADMIN_REASONS.UNVERIFIABLE,
      apiError: apiErrorInfo(error),
      plan,
      parsed,
    };
  }

  const admin = adminCheck(member, chat.type);
  if (!admin.ok) {
    return {
      ok: false,
      errorKey: adminErrorKey(admin),
      reason: admin.reason,
      plan,
      parsed,
      chat,
      admin,
    };
  }

  const username =
    typeof chat.username === 'string' && chat.username.length > 0 ? chat.username : null;
  const title = typeof chat.title === 'string' && chat.title.length > 0 ? chat.title : username || String(chat.id);
  const type = schemaChatType(chat.type) || 'channel';
  const store = planChannelStore(
    {
      tgChatId: chat.id,
      username,
      title,
      type,
      isBotAdmin: true,
      lastVerifiedAt: ctx.nowUnix,
    },
    {
      userId: ctx.userId,
      role: typeof ctx.memberRole === 'function' ? ctx.memberRole(member) : 'admin',
    },
  );

  return { ok: true, chat, admin, store, plan, parsed };
}
