// tasks/broadcastChunk.js — 25/run, start-only lock (spec §10.1; K-07/K-08).

import { api, kv, tasks } from 'sdk';
import db, { and, eq, gt, asc } from 'sdk/db';
import { users } from '../schema.js';
import { KEYS, LIMITS } from '../lib/config.js';
import { createSendLayer } from '../lib/telegram/send.js';
import { runBroadcastChunk } from '../lib/giveaways/broadcastDispatch.js';
import { trackEnqueue, trackTaskDone } from '../lib/queues.js';

export default async function broadcastChunk(input = {}) {
  const send = createSendLayer(api);
  try {
    return await runBroadcastChunk(input, {
      kv,
      now: () => Math.floor(Date.now() / 1000),
      async listBroadcastUsers(cursor) {
        const after = Number.isInteger(cursor) ? cursor : 0;
        return (
          (await db
            .select()
            .from(users)
            .where(and(eq(users.started, true), eq(users.blocked, false), gt(users.id, after)))
            .orderBy(asc(users.id))
            .limit(LIMITS.BROADCAST_BATCH)
            .all()) ?? []
        );
      },
      async sendDm(tgId, screen) {
        return send.send(tgId, screen);
      },
      async markBlocked(userId) {
        await db.update(users).set({ blocked: true }).where(eq(users.id, userId)).run();
      },
      async enqueue(name, payload, opts) {
        await tasks.enqueue(name, payload, opts);
        await trackEnqueue(kv, name);
      },
      async recordBroadcastError() {
        await kv.incr(KEYS.errKey('broadcast'), 1);
      },
    });
  } finally {
    await trackTaskDone(kv, 'broadcastChunk');
  }
}
