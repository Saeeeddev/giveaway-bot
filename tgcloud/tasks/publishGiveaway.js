// tasks/publishGiveaway.js — post the giveaway to its channel once (L2).

import { api, kv, tasks } from 'sdk';
import db, { and, eq, inArray, isNull } from 'sdk/db';
import { channels, giveaways, users } from '../schema.js';
import {
  canPublishGiveaway,
  claimPublish,
  planChannelPost,
  publishedPatch,
  releasePublish,
  usableBotUsername,
} from '../lib/giveaways/publish.js';
import { postedNotice } from '../lib/giveaways/wizardDispatch.js';
import { createSendLayer, SEND_ACTIONS } from '../lib/telegram/send.js';
import { KEYS } from '../lib/config.js';

async function loadBotUsername() {
  try {
    const cached = await kv.get('bot:me');
    const cachedName = usableBotUsername(cached && cached.username);
    if (cachedName) return cachedName;
  } catch {
    // cache miss is fine; fall through to getMe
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

async function retryPublish(giveawayId, delaySec) {
  const delay = Number.isInteger(delaySec) && delaySec > 0 ? delaySec : 30;
  await tasks.enqueue('publishGiveaway', { giveawayId }, { delay });
  await kv.incr(KEYS.qKey('publishGiveaway'), 1);
}

export default async function publishGiveaway(input = {}) {
  const giveawayId = Number(input.giveawayId);
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };

  const nowUnix = Math.floor(Date.now() / 1000);
  const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
  const allowed = canPublishGiveaway(giveaway, nowUnix);
  if (!allowed.ok) return { ok: true, skipped: true, reason: allowed.reason };

  const channel = await db.select().from(channels).where(eq(channels.id, giveaway.channel)).get();
  const owner = await db.select().from(users).where(eq(users.id, giveaway.ownerId)).get();
  if (!channel || channel.tgChatId == null) return { ok: false, reason: 'missing_channel' };
  if (!owner) return { ok: false, reason: 'missing_owner' };

  const botUsername = await loadBotUsername();
  if (!botUsername) return { ok: false, reason: 'missing_bot' };

  const claim = await claimPublish(kv, giveawayId);
  if (!claim.claimed) return { ok: true, skipped: true, reason: 'already_sent' };

  const plan = planChannelPost(giveaway, channel, { botUsername });
  const send = createSendLayer(api);
  let posted;
  try {
    posted = await send.send(plan.chatId, {
      blocks: plan.blocks,
      replyMarkup: plan.replyMarkup,
      meta: { screen: 'channelPost', lang: owner.lang || 'en' },
    });
  } catch (error) {
    await releasePublish(kv, giveawayId);
    await retryPublish(giveawayId, 30);
    throw error;
  }
  if (!posted.ok) {
    await releasePublish(kv, giveawayId);
    if (posted.action === SEND_ACTIONS.RETRY) {
      await retryPublish(giveawayId, posted.retryAfter);
    } else {
      await retryPublish(giveawayId, 60);
    }
    return posted;
  }

  const messageId = posted.result && (posted.result.message_id || posted.result.messageId);
  const updated = await db
    .update(giveaways)
    .set(publishedPatch(giveaway, messageId, nowUnix))
    .where(
      and(
        eq(giveaways.id, giveawayId),
        inArray(giveaways.status, ['scheduled', 'running']),
        isNull(giveaways.publishedMessageId),
      ),
    )
    .run();
  if (!updated || !(Number(updated.rowsAffected) > 0)) {
    return { ok: true, skipped: true, reason: 'status_changed', messageId };
  }
  if (owner.tgId) {
    const url = channel.username ? `https://t.me/${channel.username}/${messageId}` : plan.joinUrl;
    await send.send(owner.tgId, postedNotice(owner, { ...giveaway, publishedMessageId: messageId }, channel, url));
  }
  return { ok: true, published: true, messageId };
}
