// tasks/publishGiveaway.js — post the giveaway to its channel once (L2).

import { api, kv, tasks } from 'sdk';
import db, { and, eq, inArray } from 'sdk/db';
import { channels, giveaways, users } from '../schema.js';
import { KEYS } from '../lib/config.js';
import { claimPublish, planChannelPost, publishedPatch } from '../lib/giveaways/publish.js';
import { postedNotice } from '../lib/giveaways/wizardDispatch.js';
import { startLostAdmin } from '../lib/giveaways/ownerDispatch.js';
import { createSendLayer, SEND_ACTIONS } from '../lib/telegram/send.js';
import { trackEnqueue, trackTaskDone } from '../lib/queues.js';

const MAX_PUBLISH_RETRIES = 8;

async function resolveBotUsername() {
  try {
    const cached = await kv.get('bot:me');
    if (cached && cached.username) return cached.username;
  } catch {
    // fall through to getMe
  }
  try {
    const me = await api.getMe();
    if (me && me.username) {
      await kv.set('bot:me', { id: me.id ?? null, username: me.username }, { ttl: 7 * 24 * 60 * 60 });
      return me.username;
    }
  } catch {
    return null;
  }
  return null;
}

export default async function publishGiveaway(input = {}) {
  const giveawayId = Number(input.giveawayId);
  const attempt = Number.isInteger(input.attempt) ? input.attempt : 0;
  try {
    if (!Number.isInteger(giveawayId) || giveawayId <= 0) return { ok: false, reason: 'bad_id' };

    const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
    if (!giveaway) return { ok: false, reason: 'missing' };
    if (giveaway.status !== 'running' && giveaway.status !== 'scheduled') {
      return { ok: true, skipped: true, reason: `status_${giveaway.status}` };
    }
    if (giveaway.publishedMessageId != null) {
      return { ok: true, skipped: true, reason: 'already_published' };
    }
    const channel = await db.select().from(channels).where(eq(channels.id, giveaway.channel)).get();
    if (!channel || channel.tgChatId == null) {
      return { ok: false, reason: 'missing_channel' };
    }

    const claim = await claimPublish(kv, giveawayId);
    if (!claim.claimed) return { ok: true, skipped: true, reason: 'already_sent' };

    const owner = await db.select().from(users).where(eq(users.id, giveaway.ownerId)).get();
    const botUsername = await resolveBotUsername();
    const plan = planChannelPost(giveaway, channel, { botUsername });
    const send = createSendLayer(api);

    let posted;
    try {
      posted = await send.send(plan.chatId, {
        blocks: plan.blocks,
        replyMarkup: plan.replyMarkup,
        meta: { screen: 'channelPost', lang: owner && owner.lang ? owner.lang : 'en' },
      });
    } catch (error) {
      await kv.delete(claim.key);
      throw error;
    }

    if (!posted || !posted.ok) {
      await kv.delete(claim.key);
      if (posted && posted.action === SEND_ACTIONS.RETRY && attempt < MAX_PUBLISH_RETRIES) {
        const delay = Number.isInteger(posted.retryAfter) && posted.retryAfter > 0 ? posted.retryAfter + 1 : 1;
        await tasks.enqueue('publishGiveaway', { giveawayId, attempt: attempt + 1 }, { delay });
        await trackEnqueue(kv, 'publishGiveaway');
        return { ok: true, retry: true, delay };
      }
      if (posted && posted.action === SEND_ACTIONS.BLOCKED && owner) {
        await startLostAdmin(
          {
            kv,
            send,
            now: () => Math.floor(Date.now() / 1000),
            async enqueue(name, payload, opts) {
              await tasks.enqueue(name, payload, opts);
              await trackEnqueue(kv, name);
            },
          },
          giveaway,
          owner,
          channel,
        );
      }
      await kv.incr(KEYS.errKey('publishGiveaway'), 1);
      return posted || { ok: false, reason: 'send_failed' };
    }

    const messageId =
      posted.result && (posted.result.message_id || posted.result.messageId);
    const nowUnix = Math.floor(Date.now() / 1000);
    await db
      .update(giveaways)
      .set(publishedPatch(giveaway, messageId, nowUnix))
      .where(and(eq(giveaways.id, giveawayId), inArray(giveaways.status, ['scheduled', 'running'])))
      .run();
    if (owner && owner.tgId && !owner.blocked) {
      const url = channel.username ? `https://t.me/${channel.username}/${messageId}` : plan.joinUrl;
      await send.send(owner.tgId, postedNotice(owner, { ...giveaway, publishedMessageId: messageId }, channel, url));
    }
    return { ok: true, published: true, messageId };
  } finally {
    await trackTaskDone(kv, 'publishGiveaway');
  }
}
