// Platform adapter: sdk clients → pipeline deps (session S2). Not unit-tested
// in L1 (imports sdk).

import { api, cache, kv } from 'sdk';
import db, { eq } from 'sdk/db';
import { PHASE } from '../config.js';
import { createGuardsStore } from '../security/guardsStore.js';
import { createSendLayer } from '../telegram/send.js';
import { insertReferral, planUserUpsert } from '../users/register.js';
import { users, referrals, tokenLedger, giveaways, winners, channels, userChannels } from '../../schema.js';
import { planChannelStore } from '../channels/resolve.js';
import { invalidateMembershipMemo } from '../channels/membership.js';

function unixNow() {
  return Math.floor(Date.now() / 1000);
}

async function loadUserByTgId(tgId) {
  return db.select().from(users).where(eq(users.tgId, tgId)).get();
}

export async function createPlatformDeps() {
  const guards = createGuardsStore({ cache, kv });
  const send = createSendLayer(api, {
    async onBlocked() {
      // blocked flag is set by callers that have the user id
    },
  });

  let botUsername = null;
  let appId = null;
  try {
    const me = await api.getMe();
    botUsername = me && me.username ? me.username : null;
    appId = me && me.id ? me.id : null;
  } catch {
    botUsername = null;
  }

  return {
    stage: PHASE.STAGE,
    now: unixNow,
    cache,
    kv,
    tokenLedger: {
      insert: (row) => db.insert(tokenLedger).values(row).run(),
    },
    botUsername,
    appId,
    send,
    floodCmd: (tgId) => guards.flood('cmd', tgId),
    floodCb: (tgId) => guards.flood('cb', tgId),
    claimReferral: (tgId) => guards.claimReferral(tgId),
    answerCb: (params) => api.answerCallbackQuery(params),
    async upsertUser(from, opts) {
      const plan = planUserUpsert(from, opts);
      await db
        .insert(users)
        .values(plan.insert)
        .onConflictDoUpdate({ target: users.tgId, set: plan.update })
        .run();
      const row = await loadUserByTgId(from.id);
      if (opts.onStart && row && row.blocked) {
        await db.update(users).set({ blocked: false }).where(eq(users.tgId, from.id)).run();
        return { ...row, blocked: false };
      }
      return row;
    },
    async saveReferralCode(userId, code) {
      await db.update(users).set({ referralCode: code }).where(eq(users.id, userId)).run();
    },
    async saveUserLang(tgId, lang) {
      await db.update(users).set({ lang }).where(eq(users.tgId, tgId)).run();
    },
    findUserByReferralCode(code) {
      return db.select().from(users).where(eq(users.referralCode, code)).get();
    },
    insertReferral(ids) {
      return insertReferral(
        {
          insert: (row) => db.insert(referrals).values(row).run(),
        },
        ids,
      );
    },
    countReferrals(referrerId) {
      return db.$count(referrals, eq(referrals.referrerId, referrerId));
    },
    countGiveaways(ownerId) {
      return db.$count(giveaways, eq(giveaways.ownerId, ownerId));
    },
    countWins(userId) {
      return db.$count(winners, eq(winners.userId, userId));
    },
    async countParticipants(ownerId) {
      const rows = await db
        .select()
        .from(giveaways)
        .where(eq(giveaways.ownerId, ownerId))
        .all();
      let total = 0;
      for (const row of rows ?? []) {
        total += Number(row.participantsCount) || 0;
      }
      return total;
    },
    async upsertChannelFromBotMembership(plan, userRow) {
      if (!plan) return;
      const store = planChannelStore(
        {
          tgChatId: plan.chat.id,
          username: plan.username,
          title: plan.title,
          type: plan.schemaType,
          isBotAdmin: plan.isBotAdmin,
          lastVerifiedAt: plan.nowUnix ?? unixNow(),
        },
        { userId: userRow ? userRow.id : 0, role: 'admin' },
      );
      await db
        .insert(channels)
        .values(store.channels.insert)
        .onConflictDoUpdate({
          target: channels.tgChatId,
          set: store.channels.update,
        })
        .run();
      if (!userRow) return;
      const channelRow = await db
        .select()
        .from(channels)
        .where(eq(channels.tgChatId, plan.chat.id))
        .get();
      if (!channelRow) return;
      await db
        .insert(userChannels)
        .values({
          userId: userRow.id,
          channelId: channelRow.id,
          role: 'admin',
        })
        .onConflictDoUpdate({
          target: [userChannels.userId, userChannels.channelId],
          set: { role: 'admin' },
        })
        .run();
    },
    invalidateSubs(userId, chatId) {
      return invalidateMembershipMemo(cache, userId, chatId);
    },
  };
}
