// Paced participant DMs after owner cancel (session S4; spec §8.7; L2/L3).

import { api, kv, tasks } from 'sdk';
import db, { asc, eq } from 'sdk/db';
import { giveaways, participants, users } from '../schema.js';
import { KEYS, LIMITS, TTL } from '../lib/config.js';
import { t } from '../lib/i18n/t.js';
import { createSendLayer, SEND_ACTIONS } from '../lib/telegram/send.js';
import { trackEnqueue, trackTaskDone } from '../lib/queues.js';

const BATCH_SIZE = LIMITS.BROADCAST_BATCH;
const MAX_CANCEL_RETRIES = 8;

export default async function notifyCancelled(input = {}) {
  const giveawayId = Number(input.giveawayId);
  const cursor = Number.isInteger(input.cursor) && input.cursor >= 0 ? input.cursor : 0;
  const attempt = Number.isInteger(input.attempt) ? input.attempt : 0;
  try {
    if (!Number.isInteger(giveawayId) || giveawayId <= 0) return { ok: false, reason: 'bad_id' };
    const chunkClaimKey = KEYS.sentKey('notifyCancelled', `${giveawayId}:${cursor}`);
    if (attempt === 0) {
      const claim = await kv.add(chunkClaimKey, 1, { ttl: TTL.sentKey });
      if (claim !== true) return { ok: true, skipped: true };
    }
    const giveaway = await db.select().from(giveaways).where(eq(giveaways.id, giveawayId)).get();
    if (!giveaway) return { ok: false, reason: 'missing' };
    const rows =
      (await db
        .select()
        .from(participants)
        .where(eq(participants.giveawayId, giveawayId))
        .orderBy(asc(participants.id))
        .limit(BATCH_SIZE)
        .offset(cursor)
        .all()) ?? [];
    const send = createSendLayer(api);
    for (const row of rows) {
      const user = await db.select().from(users).where(eq(users.id, row.userId)).get();
      if (!user || !user.tgId || user.blocked || user.started === false) continue;
      const key = KEYS.sentKey('cancelDm', `${giveawayId}:${user.tgId}`);
      const once = await kv.add(key, 1, { ttl: TTL.sentKey });
      if (once !== true) continue;
      const result = await send.send(user.tgId, {
        blocks: [{ type: 'paragraph', text: t(user.lang || 'en', 'manage.cancelDone', { id: giveawayId }) }],
        replyMarkup: null,
        meta: { screen: 'ownerNotice', lang: user.lang || 'en' },
      });
      if (result && result.ok === false && result.action === SEND_ACTIONS.RETRY && attempt < MAX_CANCEL_RETRIES) {
        await kv.delete(key);
        const delay = Number.isInteger(result.retryAfter) && result.retryAfter > 0 ? result.retryAfter + 1 : 1;
        await tasks.enqueue(
          'notifyCancelled',
          { giveawayId, cursor, attempt: attempt + 1 },
          { delay },
        );
        await trackEnqueue(kv, 'notifyCancelled');
        return { ok: true, retry: true, cursor, delay };
      }
      if (result && result.ok === false && result.action === SEND_ACTIONS.BLOCKED) {
        await db.update(users).set({ blocked: true }).where(eq(users.id, user.id)).run();
      }
    }
    const nextCursor = rows.length === BATCH_SIZE ? cursor + rows.length : null;
    if (nextCursor != null) {
      await tasks.enqueue('notifyCancelled', { giveawayId, cursor: nextCursor });
      await trackEnqueue(kv, 'notifyCancelled');
    }
    return { ok: true, done: nextCursor == null, nextCursor };
  } finally {
    await trackTaskDone(kv, 'notifyCancelled');
  }
}
