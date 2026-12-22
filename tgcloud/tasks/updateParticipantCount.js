// Debounced channel-post participant count (spec §14.2; K-12).

import { api, cache } from 'sdk';
import db, { eq } from 'sdk/db';
import { channels, giveaways } from '../schema.js';
import { KEYS, LIMITS } from '../lib/config.js';
import { joinButtonLabel, shouldEditParticipantCount } from '../lib/giveaways/participantCount.js';
import { joinDeepLink } from '../lib/giveaways/publish.js';
import { STYLES } from '../lib/config.js';

export default async function updateParticipantCount(input = {}) {
  const giveawayId = Number(input.giveawayId);
  if (!Number.isInteger(giveawayId)) return { ok: false };
  const claimed = await cache.add(KEYS.cntPostKey(giveawayId), 1, {
    ttl: LIMITS.PARTICIPANT_COUNT_DEBOUNCE_SEC,
  });
  if (!shouldEditParticipantCount({ claimed })) {
    return { ok: true, skipped: true };
  }
  const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
  if (!giveaway || !giveaway.publishedMessageId) return { ok: true, skipped: true };
  const channel = await db.select().from(channels).where(eq(channels.id, giveaway.channel)).get();
  if (!channel) return { ok: true, skipped: true };
  let botUsername = '';
  try {
    const me = await api.getMe();
    botUsername = me && me.username ? me.username : '';
  } catch {
    botUsername = '';
  }
  const style = STYLES[giveaway.joinBtnStyle];
  const button = {
    text: joinButtonLabel(giveaway.joinBtnText, giveaway.participantsCount),
    url: joinDeepLink(botUsername, giveaway.id),
  };
  if (style) button.style = style;
  await api.editMessageReplyMarkup({
    chat_id: channel.tgChatId,
    message_id: giveaway.publishedMessageId,
    reply_markup: { inline_keyboard: [[button]] },
  });
  return { ok: true, edited: true };
}
