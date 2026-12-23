// Daily bot-lost-admin retry then auto-cancel (session S4; spec §15.1; F-17).

import { api, kv, tasks } from 'sdk';
import db, { and, eq, inArray } from 'sdk/db';
import { channels, giveaways, users } from '../schema.js';
import { KEYS } from '../lib/config.js';
import { t } from '../lib/i18n/t.js';
import { planLostAdminRetry } from '../lib/giveaways/owner.js';
import { planInPlaceChannelEdit } from '../lib/giveaways/edit.js';
import { adminCheck } from '../lib/channels/adminCheck.js';
import { createSendLayer } from '../lib/telegram/send.js';

export default async function retryLostAdmin(input = {}) {
  const giveawayId = Number(input.giveawayId);
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };
  const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
  if (!giveaway) return { ok: false, reason: 'missing' };
  const channel = await db.select().from(channels).where(eq(channels.id, giveaway.channel)).get();
  const owner = await db.select().from(users).where(eq(users.id, giveaway.ownerId)).get();
  const key = KEYS.lostAdminKey(giveawayId);
  const kvState = (await kv.get(key)) || {};
  const nowUnix = Math.floor(Date.now() / 1000);

  let isBotAdmin = false;
  if (channel && channel.tgChatId != null) {
    try {
      const me = await api.getMe();
      const member = await api.getChatMember({ chat_id: channel.tgChatId, user_id: me.id });
      isBotAdmin = adminCheck(member, channel.type).ok;
    } catch {
      isBotAdmin = false;
    }
  }

  const plan = planLostAdminRetry({ giveaway, kvState, nowUnix, isBotAdmin });
  const send = createSendLayer(api);
  const title = channel ? channel.title || channel.username || '' : '';
  const lang = owner && owner.lang ? owner.lang : 'en';

  if (plan.action === 'resume') {
    if (typeof kv.delete === 'function') await kv.delete(key);
    return { ok: true, resumed: true };
  }

  if (plan.action === 'cancel' && plan.ok) {
    const result = await db
      .update(giveaways)
      .set(plan.set)
      .where(and(eq(giveaways.id, giveawayId), inArray(giveaways.status, plan.where.statusIn)))
      .run();
    if (result && Number(result.rowsAffected) > 0) {
      const row = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
      if (row) {
        const post = planInPlaceChannelEdit({ ...row, status: 'cancelled' }, channel, {
          cancelled: true,
          lang,
        });
        if (post.inPlace) {
          await send.edit(post.chatId, post.messageId, {
            blocks: post.blocks,
            replyMarkup: post.replyMarkup,
            meta: { screen: 'channelPost', lang },
          });
        }
      }
      if (owner && owner.tgId) {
        await send.send(owner.tgId, {
          blocks: [
            {
              type: 'paragraph',
              text: t(lang, 'errors.botLostAdminCancel', { id: giveawayId, channel: title }),
            },
          ],
          replyMarkup: null,
          meta: { screen: 'ownerNotice', lang },
        });
      }
      await tasks.enqueue('notifyCancelled', { giveawayId, cursor: 0 });
    }
    if (typeof kv.delete === 'function') await kv.delete(key);
    return { ok: true, cancelled: Boolean(result && Number(result.rowsAffected) > 0) };
  }

  if (plan.kvSet) await kv.set(key, plan.kvSet);
  if (plan.dm && owner && owner.tgId) {
    await send.send(owner.tgId, {
      blocks: [{ type: 'paragraph', text: t(lang, 'errors.botLostAdmin', { channel: title }) }],
      replyMarkup: null,
      meta: { screen: 'ownerNotice', lang },
    });
  }
  if (plan.enqueueRetry) {
    await tasks.enqueue(plan.enqueueRetry.task, plan.enqueueRetry.input, {
      delay: plan.enqueueRetry.delay,
    });
  }
  return { ok: true, retried: true };
}
