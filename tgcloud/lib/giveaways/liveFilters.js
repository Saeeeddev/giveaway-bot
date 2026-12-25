// Live entry-filter readings the bot can actually check (boosts, account level).
// Pure Node: no sdk. Callers pass the Bot API adapter.

/**
 * Telegram account level from getChat().rating.level.
 * Missing rating counts as 0, so a required threshold fails closed.
 *
 * @param {object} user
 * @param {{ getChat?: Function }} api
 * @returns {Promise<number>}
 */
export async function readAccountLevel(user, api) {
  const uid = user && (user.tgId ?? user.id);
  if (!api || typeof api.getChat !== 'function' || uid == null) return 0;
  try {
    const chat = await api.getChat({ chat_id: uid });
    const level = chat && chat.rating && chat.rating.level;
    return Number.isInteger(level) ? level : 0;
  } catch {
    return 0;
  }
}

/**
 * Boosts the user currently has on one chat. A failed read counts as 0.
 *
 * @param {{ getUserChatBoosts?: Function }} api
 * @param {number|string} chatId
 * @param {number|string} userId
 * @returns {Promise<number>}
 */
export async function readBoostCount(api, chatId, userId) {
  if (!api || typeof api.getUserChatBoosts !== 'function' || chatId == null || userId == null) return 0;
  try {
    const result = await api.getUserChatBoosts({ chat_id: chatId, user_id: userId });
    return result && Array.isArray(result.boosts) ? result.boosts.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Host chat id for a boost check.
 *
 * @param {object} giveaway
 * @param {{ getChannel?: Function }} [deps]
 * @returns {Promise<number|string|null>}
 */
export async function boostChatId(giveaway, deps = {}) {
  const channel = giveaway && giveaway.channel;
  if (channel && typeof channel === 'object' && channel.tgChatId != null) return channel.tgChatId;
  if (channel != null && typeof deps.getChannel === 'function') {
    const row = await deps.getChannel(channel);
    if (row && row.tgChatId != null) return row.tgChatId;
  }
  return null;
}
