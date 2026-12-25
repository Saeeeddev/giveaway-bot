// Live entry-filter readings the bot can actually check (boosts, account level).
// Pure Node: no sdk. Callers pass the Bot API adapter.

/**
 * Account level from signals Telegram exposes for a user the bot can see.
 * 0 = no username and no profile photo, 1 = one of those, 2 = both.
 *
 * @param {{ username?: string|null, photoCount?: number }} signals
 * @returns {number}
 */
export function accountLevelFromSignals(signals = {}) {
  const username = typeof signals.username === 'string' ? signals.username.trim() : '';
  const photoCount = Number(signals.photoCount);
  let level = 0;
  if (username) level += 1;
  if (Number.isFinite(photoCount) && photoCount > 0) level += 1;
  return level;
}

/**
 * @param {object} user
 * @param {{ getChat?: Function, getUserProfilePhotos?: Function }} api
 * @returns {Promise<number>}
 */
export async function readAccountLevel(user, api) {
  const uid = user && (user.tgId ?? user.id);
  let username = user && typeof user.username === 'string' ? user.username : '';
  let photoCount = 0;
  if (api && typeof api.getChat === 'function' && uid != null) {
    try {
      const chat = await api.getChat({ chat_id: uid });
      if (chat && typeof chat.username === 'string' && chat.username) username = chat.username;
      if (chat && chat.photo) photoCount = 1;
    } catch {
      // Keep any username already known from the update.
    }
  }
  if (photoCount === 0 && api && typeof api.getUserProfilePhotos === 'function' && uid != null) {
    try {
      const photos = await api.getUserProfilePhotos({ user_id: uid, limit: 1 });
      const total = photos && Number(photos.total_count);
      if (Number.isFinite(total) && total > 0) photoCount = total;
    } catch {
      // A failed photo read leaves the level at the username signal only.
    }
  }
  return accountLevelFromSignals({ username, photoCount });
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
