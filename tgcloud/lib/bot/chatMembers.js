// Decisions for my_chat_member / chat_member (session S2; spec §6.4).

import { adminCheck } from '../channels/adminCheck.js';
import { membershipMemoKey } from '../channels/membership.js';

/**
 * When the bot's membership in a chat changes, decide the channels upsert.
 *
 * @param {object} update ChatMemberUpdated
 * @param {number} botId
 */
export function planBotMembership(update, botId) {
  if (!update || typeof update !== 'object' || !update.chat) return null;
  const neu = update.new_chat_member;
  if (!neu || !neu.user || neu.user.id !== botId) return null;
  const admin = adminCheck(neu, update.chat.type);
  const username =
    typeof update.chat.username === 'string' ? update.chat.username : null;
  const title =
    typeof update.chat.title === 'string'
      ? update.chat.title
      : username || String(update.chat.id);
  return {
    chat: update.chat,
    isBotAdmin: admin.ok,
    schemaType: admin.schemaType || (update.chat.type === 'channel' ? 'channel' : 'chat'),
    username,
    title,
    inviterId: update.from && Number.isFinite(update.from.id) ? update.from.id : null,
    nowUnix: Number.isInteger(update.date) ? update.date : null,
  };
}

/**
 * chat_member: only invalidate the subscription memo for that user+chat.
 *
 * @param {object} update ChatMemberUpdated
 * @returns {{ userId: number, chatId: number, key: string }|null}
 */
export function planMembershipInvalidation(update) {
  if (!update || !update.chat || !update.new_chat_member || !update.new_chat_member.user) {
    return null;
  }
  const user = update.new_chat_member.user;
  if (user.is_bot) return null;
  const userId = user.id;
  const chatId = update.chat.id;
  if (!Number.isFinite(userId) || !Number.isFinite(chatId)) return null;
  return { userId, chatId, key: membershipMemoKey(userId, chatId) };
}
