// Paced participant DMs after owner cancel (session S4; spec §8.7; L2/L3).

import { api, kv, tasks } from 'sdk';
import db, { eq } from 'sdk/db';
import { giveaways, participants, users } from '../schema.js';
import { KEYS } from '../lib/config.js';
import { t } from '../lib/i18n/t.js';
import { planNotifyCancelled } from '../lib/giveaways/owner.js';
import { createSendLayer } from '../lib/telegram/send.js';

export default async function notifyCancelled(input = {}) {
  const giveawayId = Number(input.giveawayId);
  const cursor = Number.isInteger(input.cursor) ? input.cursor : 0;
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };
  const claim = await kv.add(KEYS.sentKey('notifyCancelled', `${giveawayId}:${cursor}`), 1);
  if (claim !== true) return { ok: true, skipped: true };
  const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
  if (!giveaway) return { ok: false, reason: 'missing' };
  const rows = (await db.select().from(participants).where(eq(participants.giveawayId, giveawayId)).all()) ?? [];
  const plan = planNotifyCancelled(rows, cursor, 25);
  const send = createSendLayer(api);
  for (const userId of plan.userIds) {
    const user = await db.select().from(users).where(eq(users.id, userId)).get();
    if (!user || !user.tgId || user.blocked) continue;
    const key = KEYS.sentKey('cancelDm', `${giveawayId}:${user.tgId}`);
    const once = await kv.add(key, 1);
    if (once !== true) continue;
    await send.send(user.tgId, {
      blocks: [{ type: 'paragraph', text: t(user.lang || 'en', 'manage.cancelDone', { id: giveawayId }) }],
      replyMarkup: null,
      meta: { screen: 'ownerNotice', lang: user.lang || 'en' },
    });
  }
  if (plan.nextCursor != null) {
    await tasks.enqueue('notifyCancelled', { giveawayId, cursor: plan.nextCursor });
    await kv.incr(KEYS.qKey('notifyCancelled'), 1);
  }
  return { ok: true, done: plan.done, nextCursor: plan.nextCursor };
}
