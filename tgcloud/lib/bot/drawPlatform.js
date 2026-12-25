// SDK adapter for draw/verify/publish tasks (session S6). Imports sdk.

import { api, cache, kv, tasks } from 'sdk';
import db, { eq, and, or, gt, inArray, sql, asc } from 'sdk/db';
import {
  channels,
  giveawayChannels,
  giveaways,
  participants,
  users,
  winners,
} from '../../schema.js';
import { DRAW_RETRY_GRACE_SEC } from '../giveaways/draw.js';
import { membershipStatus } from '../channels/membership.js';
import { boostChatId, readBoostCount } from '../giveaways/liveFilters.js';
import { createSendLayer } from '../telegram/send.js';
import { KEYS, LIMITS } from '../config.js';
import { RESULTS_MODES } from '../giveaways/results.js';
import { trackEnqueue } from '../queues.js';

function unixNow() {
  return Math.floor(Date.now() / 1000);
}

function rowsAffected(result) {
  if (result && Number.isInteger(result.rowsAffected)) return result.rowsAffected;
  return 0;
}

export async function createDrawTaskDeps(extra = {}) {
  const send = createSendLayer(api);
  return {
    cache,
    kv,
    api,
    now: unixNow,
    conditionChecks: {
      async membership(channel, user) {
        const botIsAdmin = Boolean(channel && channel.isBotAdmin === true);
        if (!botIsAdmin) return { met: false, unverifiable: true };
        const chatId = channel.tgChatId ?? channel.id;
        const tgId = user.tgId ?? user.id;
        try {
          const member = await api.getChatMember({ chat_id: chatId, user_id: tgId });
          return membershipStatus(member, { botIsAdmin });
        } catch {
          return { met: false, unverifiable: true };
        }
      },
      async boosts(giveaway, user) {
        const chatId = await boostChatId(giveaway, {
          getChannel: (id) => db.select().from(channels).where(eq(channels.id, id)).get(),
        });
        const count = await readBoostCount(api, chatId, user && (user.tgId ?? user.id));
        return { count };
      },
    },
    async loadGiveaway(id) {
      return db.select().from(giveaways).where(eq(giveaways.id, id)).get();
    },
    async loadUser(id) {
      return db.select().from(users).where(eq(users.id, id)).get();
    },
    async getChannel(channelId) {
      if (channelId && typeof channelId === 'object') return channelId;
      return db.select().from(channels).where(eq(channels.id, channelId)).get();
    },
    async listRequiredChannels(giveawayId) {
      const links =
        (await db.select().from(giveawayChannels).where(eq(giveawayChannels.giveawayId, giveawayId)).all()) ?? [];
      const out = [];
      for (const link of links) {
        const ch = await db.select().from(channels).where(eq(channels.id, link.channelId)).get();
        if (ch) out.push(ch);
      }
      return out;
    },
    async listParticipants(giveawayId) {
      return (
        (await db
          .select()
          .from(participants)
          .where(eq(participants.giveawayId, giveawayId))
          .orderBy(asc(participants.id))
          .all()) ?? []
      );
    },
    async pageParticipants(giveawayId, cursorId = 0, pageSize = LIMITS.DRAW_PAGE_SIZE) {
      const after = Number.isInteger(cursorId) && cursorId > 0 ? cursorId : 0;
      const rows =
        (await db
          .select({ id: participants.id, userId: participants.userId })
          .from(participants)
          .where(and(eq(participants.giveawayId, giveawayId), gt(participants.id, after)))
          .orderBy(asc(participants.id))
          .limit(pageSize)
          .all()) ?? [];
      const last = rows.length ? rows[rows.length - 1].id : null;
      return {
        ids: rows.map((row) => row.userId),
        nextCursor: rows.length === pageSize ? last : null,
      };
    },
    async listWinners(giveawayId) {
      return (
        (await db
          .select()
          .from(winners)
          .where(eq(winners.giveawayId, giveawayId))
          .orderBy(asc(winners.rank))
          .all()) ?? []
      );
    },
    async deleteUnverifiedWinners(giveawayId) {
      await db
        .delete(winners)
        .where(and(eq(winners.giveawayId, giveawayId), eq(winners.verified, false)))
        .run();
    },
    async claimDraw(giveawayId, patch, nowUnix) {
      const graceBefore = nowUnix - DRAW_RETRY_GRACE_SEC;
      const result = await db
        .update(giveaways)
        .set(patch)
        .where(
          and(
            eq(giveaways.id, giveawayId),
            or(
              inArray(giveaways.status, ['running', 'scheduled']),
              and(
                eq(giveaways.status, 'verifying'),
                sql`COALESCE(${giveaways.drawRetryAt}, 0) < ${graceBefore}`,
              ),
            ),
          ),
        )
        .run();
      return rowsAffected(result) > 0;
    },
    async saveDrawState(giveawayId, drawState) {
      await db.update(giveaways).set({ drawState }).where(eq(giveaways.id, giveawayId)).run();
    },
    async insertWinners(giveawayId, rows, nowUnix) {
      for (const row of rows) {
        await db
          .insert(winners)
          .values({
            giveawayId,
            userId: row.userId,
            rank: row.rank,
            verified: false,
            drawnAt: nowUnix,
          })
          .onConflictDoNothing({ target: [winners.giveawayId, winners.userId] })
          .run();
      }
    },
    async markVerified(giveawayId, userId) {
      await db
        .update(winners)
        .set({ verified: true })
        .where(and(eq(winners.giveawayId, giveawayId), eq(winners.userId, userId)))
        .run();
    },
    async markRemoved(giveawayId, userId, reason) {
      await db
        .update(winners)
        .set({ removedReason: reason, verified: false })
        .where(and(eq(winners.giveawayId, giveawayId), eq(winners.userId, userId)))
        .run();
    },
    async finishGiveaway(giveawayId) {
      const result = await db
        .update(giveaways)
        .set({ status: 'finished' })
        .where(and(eq(giveaways.id, giveawayId), eq(giveaways.status, 'verifying')))
        .run();
      return rowsAffected(result) > 0;
    },
    async enqueue(name, payload, opts) {
      await tasks.enqueue(name, payload, opts);
      await trackEnqueue(kv, name);
    },
    async publishChannel({ chatId, screen, mode }) {
      if (mode.mode === RESULTS_MODES.EDIT && mode.editMessageId) {
        return send.edit(chatId, mode.editMessageId, screen);
      }
      const options = {};
      if (mode.mode === RESULTS_MODES.REPLY && mode.replyToMessageId) {
        options.replyToMessageId = mode.replyToMessageId;
      }
      return send.send(chatId, screen, options);
    },
    async sendDm(tgId, screen) {
      return send.send(tgId, screen);
    },
    pageSize: LIMITS.DRAW_PAGE_SIZE,
    ...extra,
  };
}
