// Platform adapter: sdk clients → pipeline deps (session S2). Not unit-tested
// in L1 (imports sdk).

import { api, cache, kv, tasks } from 'sdk';
import db, { eq, and, inArray } from 'sdk/db';
import { PHASE, SUPER_ADMIN_TG_IDS } from '../config.js';
import { createGuardsStore } from '../security/guardsStore.js';
import { createSendLayer } from '../telegram/send.js';
import { insertReferral, planUserUpsert } from '../users/register.js';
import {
  users,
  referrals,
  tokenLedger,
  giveaways,
  giveawayChannels,
  winners,
  channels,
  participants,
  userChannels,
  drafts,
  admins,
  adminAudit,
} from '../../schema.js';
import { createFsmStore } from '../fsm/fsmStore.js';
import { planChannelStore } from '../channels/resolve.js';
import { invalidateMembershipMemo } from '../channels/membership.js';

function unixNow() {
  return Math.floor(Date.now() / 1000);
}

async function loadUserByTgId(tgId) {
  return db.select().from(users).where(eq(users.tgId, tgId)).get();
}

function rowsAffected(result) {
  if (result && Number.isInteger(result.rowsAffected)) return result.rowsAffected;
  if (Array.isArray(result)) return result.length;
  return 0;
}

function firstReturned(result) {
  if (Array.isArray(result) && result[0]) return result[0];
  return null;
}

function channelIdOf(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function loadChannelsByIds(ids) {
  const unique = [];
  const seen = new Set();
  for (const id of ids ?? []) {
    const n = channelIdOf(id);
    if (n == null || seen.has(n)) continue;
    seen.add(n);
    unique.push(n);
  }
  if (unique.length === 0) return new Map();
  const rows = (await db.select().from(channels).where(inArray(channels.id, unique)).all()) ?? [];
  return new Map(rows.map((ch) => [ch.id, ch]));
}

async function resolveOwnerHasPremium() {
  for (const tgId of SUPER_ADMIN_TG_IDS) {
    const row = await loadUserByTgId(tgId);
    if (row && (row.isPremium === true || row.isPremium === 1)) return true;
  }
  return false;
}

export async function createPlatformDeps() {
  const guards = createGuardsStore({ cache, kv });
  const send = createSendLayer(api, {
    async onBlocked(_error, chatId) {
      const tgId = Number(chatId);
      if (!Number.isInteger(tgId) || tgId <= 0) return;
      await db.update(users).set({ blocked: true }).where(eq(users.tgId, tgId)).run();
    },
    async onSentPhoto(fileId) {
      try {
        await kv.set('banner:file_id', fileId);
      } catch {
        // cache miss is fine; next send still uses the Mini App URL
      }
    },
  });

  let botUsername = null;
  let appId = null;
  let bannerFileId = null;
  try {
    const cached = await kv.get('bot:me');
    if (cached && cached.id) {
      botUsername = cached.username || null;
      appId = cached.id;
    } else {
      const me = await api.getMe();
      botUsername = me && me.username ? me.username : null;
      appId = me && me.id ? me.id : null;
      await kv.set('bot:me', { id: appId, username: botUsername }, { ttl: 7 * 24 * 60 * 60 });
    }
    const storedBanner = await kv.get('banner:file_id');
    if (typeof storedBanner === 'string' && storedBanner.length > 0) bannerFileId = storedBanner;
  } catch {
    botUsername = botUsername || null;
  }

  const ownerHasPremium = await resolveOwnerHasPremium();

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
    bannerFileId,
    ownerHasPremium,
    superAdminTgIds: SUPER_ADMIN_TG_IDS,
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
    fsm: createFsmStore(kv),
    api,
    botId: appId,
    enqueue: (name, input, opts) => tasks.enqueue(name, input, opts),
    async listUserChannels(userId) {
      const links = (await db.select().from(userChannels).where(eq(userChannels.userId, userId)).all()) ?? [];
      const byId = await loadChannelsByIds(links.map((link) => link.channelId));
      const out = [];
      for (const link of links) {
        const ch = byId.get(link.channelId);
        if (ch) out.push(ch);
      }
      return out;
    },
    getChannel(id) {
      const n = Number(id);
      return db.select().from(channels).where(eq(channels.id, n)).get();
    },
    async storeChannel(store, chat) {
      await db
        .insert(channels)
        .values(store.channels.insert)
        .onConflictDoUpdate({ target: channels.tgChatId, set: store.channels.update })
        .run();
      const row = await db.select().from(channels).where(eq(channels.tgChatId, chat.id)).get();
      if (row && store.userChannels.insert.userId) {
        await db
          .insert(userChannels)
          .values({ ...store.userChannels.insert, channelId: row.id })
          .onConflictDoUpdate({
            target: [userChannels.userId, userChannels.channelId],
            set: { role: store.userChannels.insert.role },
          })
          .run();
      }
      return row;
    },
    async saveDraft(userId, state) {
      const row = {
        userId,
        giveawayId: state.data && state.data.giveawayId ? state.data.giveawayId : null,
        step: state.step,
        data: state.data,
        updatedAt: state.updatedAt,
      };
      await db
        .insert(drafts)
        .values(row)
        .onConflictDoUpdate({
          target: drafts.userId,
          set: { step: row.step, data: row.data, giveawayId: row.giveawayId, updatedAt: row.updatedAt },
        })
        .run();
    },
    async loadDraft(userId) {
      return db.select().from(drafts).where(eq(drafts.userId, userId)).get();
    },
    async deleteDraft(userId) {
      const row = await db.select().from(drafts).where(eq(drafts.userId, userId)).get();
      if (!row) return false;
      await db.delete(drafts).where(eq(drafts.userId, userId)).run();
      return true;
    },
    async saveGiveaway(payload, required) {
      const { id: existingId, nowUnix: _now, requiredChannels: _rc, ...row } = payload;
      void _now;
      void _rc;
      const channelId = channelIdOf(row.channel);
      if (channelId == null) return null;
      row.channel = channelId;
      const writeLinks = async (giveawayId) => {
        await db.delete(giveawayChannels).where(eq(giveawayChannels.giveawayId, giveawayId)).run();
        if (!Array.isArray(required)) return;
        for (const ch of required) {
          const requiredId = channelIdOf(ch && ch.id);
          if (requiredId == null) continue;
          await db
            .insert(giveawayChannels)
            .values({ giveawayId, channelId: requiredId })
            .run();
        }
      };
      if (existingId) {
        const current = await db.select().from(giveaways).where(eq(giveaways.id, existingId)).get();
        if (!current || current.ownerId !== payload.ownerId || current.status !== 'draft') {
          return current;
        }
        await db.update(giveaways).set(row).where(eq(giveaways.id, existingId)).run();
        await writeLinks(existingId);
        return { ...current, ...row, id: existingId };
      }
      const inserted = await db.insert(giveaways).values(row).returning();
      const created = firstReturned(inserted);
      if (!created || created.id == null) return null;
      await writeLinks(created.id);
      return created;
    },
    loadGiveaway(id) {
      return db.select().from(giveaways).where(eq(giveaways.id, id)).get();
    },
    async updateGiveaway(id, patch) {
      await db.update(giveaways).set(patch).where(eq(giveaways.id, id)).run();
    },
    async updateGiveawayWhere(set, where) {
      if (!where || where.id == null) return { rowsAffected: 0 };
      const conditions = [eq(giveaways.id, where.id)];
      if (where.version != null) conditions.push(eq(giveaways.version, where.version));
      if (Array.isArray(where.statusIn) && where.statusIn.length > 0) {
        conditions.push(inArray(giveaways.status, where.statusIn));
      }
      const result = await db
        .update(giveaways)
        .set(set)
        .where(and(...conditions))
        .run();
      return { rowsAffected: rowsAffected(result) };
    },
    async listGiveawaysByOwner(ownerId) {
      const rows = (await db.select().from(giveaways).where(eq(giveaways.ownerId, ownerId)).all()) ?? [];
      const byId = await loadChannelsByIds(rows.map((row) => row.channel));
      return rows.map((row) => ({ ...row, channel: byId.get(row.channel) || row.channel }));
    },
    async listGiveawaysByChannel(channelId) {
      const rows = (await db.select().from(giveaways).where(eq(giveaways.channel, channelId)).all()) ?? [];
      const byId = await loadChannelsByIds(rows.map((row) => row.channel));
      return rows.map((row) => ({ ...row, channel: byId.get(row.channel) || row.channel }));
    },
    async listParticipants(giveawayId) {
      return (await db.select().from(participants).where(eq(participants.giveawayId, giveawayId)).all()) ?? [];
    },
    loadUser(id) {
      return db.select().from(users).where(eq(users.id, id)).get();
    },
    getChannelByTgChatId(tgChatId) {
      return db.select().from(channels).where(eq(channels.tgChatId, tgChatId)).get();
    },
    async getParticipant(giveawayId, userId) {
      const rows =
        (await db.select().from(participants).where(eq(participants.giveawayId, giveawayId)).all()) ?? [];
      return rows.find((r) => r.userId === userId) || null;
    },
    async insertParticipant(row) {
      try {
        await db.insert(participants).values(row).run();
        return { inserted: true };
      } catch (error) {
        const text = `${error && error.code} ${error && error.message}`;
        if (/unique|UNIQUE|constraint/i.test(text)) return { inserted: false };
        throw error;
      }
    },
    async getAdmin(tgId) {
      return db.select().from(admins).where(eq(admins.tgId, tgId)).get();
    },
    async listAdmins() {
      return (await db.select().from(admins).all()) ?? [];
    },
    async addAdmin(row) {
      await db.insert(admins).values(row).run();
    },
    async updateAdminRole(tgId, role) {
      await db.update(admins).set({ role }).where(eq(admins.tgId, tgId)).run();
    },
    async removeAdmin(tgId) {
      await db.delete(admins).where(eq(admins.tgId, tgId)).run();
    },
    async insertAudit(row) {
      await db.insert(adminAudit).values(row).run();
    },
    async listAudit() {
      return (await db.select().from(adminAudit).all()) ?? [];
    },
    async listUsers() {
      return (await db.select().from(users).all()) ?? [];
    },
    async listAllGiveaways() {
      return (await db.select().from(giveaways).all()) ?? [];
    },
    async listActiveGiveaways() {
      const rows =
        (await db
          .select()
          .from(giveaways)
          .where(inArray(giveaways.status, ['running', 'scheduled']))
          .all()) ?? [];
      const byId = await loadChannelsByIds(rows.map((row) => row.channel));
      return rows.map((row) => ({ ...row, channel: byId.get(row.channel) || row.channel }));
    },
    async findUserByTgId(tgId) {
      return db.select().from(users).where(eq(users.tgId, tgId)).get();
    },
    async setUserBlocked(id, blocked) {
      await db.update(users).set({ blocked: Boolean(blocked) }).where(eq(users.id, id)).run();
    },
    async forceCancelGiveaway(id) {
      await db
        .update(giveaways)
        .set({ status: 'cancelled' })
        .where(and(eq(giveaways.id, id), inArray(giveaways.status, ['scheduled', 'running', 'verifying'])))
        .run();
    },
    async newJobId() {
      const n = await kv.incr('broadcast:seq', 1);
      return String(n);
    },
    async listBroadcastJobs() {
      const max = Number(await kv.get('broadcast:seq')) || 0;
      const jobs = [];
      for (let i = Math.max(1, max - 20); i <= max; i += 1) {
        const job = await kv.get(`broadcast:${i}`);
        if (job && !job.done) jobs.push({ id: String(i), ...job });
      }
      return jobs;
    },
    async listRequiredChannels(giveawayId) {
      const links =
        (await db.select().from(giveawayChannels).where(eq(giveawayChannels.giveawayId, giveawayId)).all()) ?? [];
      const byId = await loadChannelsByIds(links.map((link) => link.channelId));
      const out = [];
      for (const link of links) {
        const ch = byId.get(link.channelId);
        if (ch) out.push(ch);
      }
      return out;
    },
  };
}
