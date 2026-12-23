// Debounced channel-post participant count (spec §14.2; K-12).

import { api, cache, kv } from 'sdk';
import db, { eq } from 'sdk/db';
import { channels, giveaways } from '../schema.js';
import { KEYS, LIMITS, STYLES } from '../lib/config.js';
import { joinButtonLabel, shouldEditParticipantCount } from '../lib/giveaways/participantCount.js';
import { joinDeepLink } from '../lib/giveaways/publish.js';
import { trackTaskDone } from '../lib/queues.js';

export default async function updateParticipantCount(input = {}) {
  const giveawayId = Number(input.giveawayId);
  try {
    if (!Number.isInteger(giveawayId) || giveawayId <= 0) return { ok: false };
    const lockKey = KEYS.cntPostKey(giveawayId);
    const claimed = await cache.add(lockKey, 1, {
      ttl: LIMITS.PARTICIPANT_COUNT_DEBOUNCE_SEC,
    });
    if (!shouldEditParticipantCount({ claimed })) {
      return { ok: true, skipped: true };
    }
    const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
    if (!giveaway || !giveaway.publishedMessageId) {
      await cache.delete(lockKey);
      return { ok: true, skipped: true, reason: 'not_published' };
    }
    const channel = await db.select().from(channels).where(eq(channels.id, giveaway.channel)).get();
    if (!channel) {
      await cache.delete(lockKey);
      return { ok: true, skipped: true, reason: 'missing_channel' };
    }
    let botUsername = '';
    try {
      const cached = await kv.get('bot:me');
      if (cached && cached.username) {
        botUsername = cached.username;
      } else {
        const me = await api.getMe();
        botUsername = me && me.username ? me.username : '';
      }
    } catch {
      botUsername = '';
    }
    const style = STYLES[giveaway.joinBtnStyle];
    const button = {
      text: joinButtonLabel(giveaway.joinBtnText, giveaway.participantsCount),
      url: joinDeepLink(botUsername, giveaway.id),
    };
    if (style) button.style = style;
    try {
      await api.editMessageReplyMarkup({
        chat_id: channel.tgChatId,
        message_id: giveaway.publishedMessageId,
        reply_markup: { inline_keyboard: [[button]] },
      });
    } catch (error) {
      if (error && error.code === 400 && /message is not modified/i.test(String(error.description || ''))) {
        return { ok: true, ignored: true };
      }
      if (error && error.code === 429) {
        await kv.incr(KEYS.errKey('updateParticipantCount'), 1);
        return { ok: false, retry: true };
      }
      throw error;
    }
    return { ok: true, edited: true };
  } finally {
    await trackTaskDone(kv, 'updateParticipantCount');
  }
}
