// tasks/publishGiveaway.js — post the giveaway to its channel once (L2).

import { api, kv } from 'sdk';
import db, { eq } from 'sdk/db';
import { channels, giveaways, users } from '../schema.js';
import { claimPublish, planChannelPost, publishedPatch } from '../lib/giveaways/publish.js';
import { postedNotice } from '../lib/giveaways/wizardDispatch.js';
import { createSendLayer } from '../lib/telegram/send.js';

export default async function publishGiveaway(input = {}) {
  const giveawayId = Number(input.giveawayId);
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };
  const claim = await claimPublish(kv, giveawayId);
  if (!claim.claimed) return { ok: true, skipped: true, reason: 'already_sent' };

  const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
  if (!giveaway) return { ok: false, reason: 'missing' };
  const channel = await db.select().from(channels).where(eq(channels.id, giveaway.channel)).get();
  const owner = await db.select().from(users).where(eq(users.id, giveaway.ownerId)).get();
  let botUsername = null;
  try {
    const me = await api.getMe();
    botUsername = me && me.username;
  } catch {
    botUsername = null;
  }
  const plan = planChannelPost(giveaway, channel, { botUsername });
  const send = createSendLayer(api);
  const posted = await send.send(plan.chatId, {
    blocks: plan.blocks,
    replyMarkup: plan.replyMarkup,
    meta: { screen: 'channelPost', lang: owner && owner.lang ? owner.lang : 'en' },
  });
  if (!posted.ok) return posted;
  const messageId =
    posted.result && (posted.result.message_id || posted.result.messageId);
  const nowUnix = Math.floor(Date.now() / 1000);
  await db
    .update(giveaways)
    .set(publishedPatch(giveaway, messageId, nowUnix))
    .where(eq(giveaways.id, giveawayId))
    .run();
  if (owner && owner.tgId) {
    const url = channel && channel.username ? `https://t.me/${channel.username}/${messageId}` : plan.joinUrl;
    await send.send(owner.tgId, postedNotice(owner, { ...giveaway, publishedMessageId: messageId }, channel, url));
  }
  return { ok: true, published: true, messageId };
}
