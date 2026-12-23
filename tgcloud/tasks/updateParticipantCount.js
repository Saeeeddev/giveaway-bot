// Debounced channel-post participant count (spec §14.2; K-12).

import { api, cache, kv, tasks } from 'sdk';
import db, { eq } from 'sdk/db';
import { channels, giveaways } from '../schema.js';
import { KEYS, LIMITS } from '../lib/config.js';
import { joinButtonLabel, planParticipantCountDebounce } from '../lib/giveaways/participantCount.js';
import { joinDeepLink, usableBotUsername } from '../lib/giveaways/publish.js';
import { STYLES } from '../lib/config.js';

async function loadBotUsername() {
  try {
    const cached = await kv.get('bot:me');
    const cachedName = usableBotUsername(cached && cached.username);
    if (cachedName) return cachedName;
  } catch {
    // cache miss is fine
  }
  try {
    const me = await api.getMe();
    const username = usableBotUsername(me && me.username);
    if (me && me.id) {
      await kv.set('bot:me', { id: me.id, username }, { ttl: 7 * 24 * 60 * 60 });
    }
    return username;
  } catch {
    return null;
  }
}

export default async function updateParticipantCount(input = {}) {
  const giveawayId = Number(input.giveawayId);
  if (!Number.isInteger(giveawayId)) return { ok: false };
  const claimed = await cache.add(KEYS.cntPostKey(giveawayId), 1, {
    ttl: LIMITS.PARTICIPANT_COUNT_DEBOUNCE_SEC,
  });
  const plan = planParticipantCountDebounce({ claimed });
  if (!plan.edit) {
    if (plan.reschedule) {
      const trail = await cache.add(`cnt:trail:${giveawayId}`, 1, {
        ttl: LIMITS.PARTICIPANT_COUNT_DEBOUNCE_SEC,
      });
      if (trail === true) {
        await tasks.enqueue('updateParticipantCount', { giveawayId }, { delay: plan.delaySec });
      }
    }
    return { ok: true, skipped: true, rescheduled: plan.reschedule };
  }
  const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
  if (!giveaway || !giveaway.publishedMessageId) return { ok: true, skipped: true };
  const channel = await db.select().from(channels).where(eq(channels.id, giveaway.channel)).get();
  if (!channel) return { ok: true, skipped: true };
  const botUsername = await loadBotUsername();
  if (!botUsername) return { ok: false, reason: 'missing_bot' };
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
