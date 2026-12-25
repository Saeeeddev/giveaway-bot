// Platform adapter: sdk clients → pipeline deps (session S2). Not unit-tested
// in L1 (imports sdk).

import { api, cache, kv, tasks } from 'sdk';
import db, { eq, and, inArray } from 'sdk/db';
import { PHASE, SUPER_ADMIN_TG_IDS, KEYS } from '../config.js';
import { resolveAdminRole } from '../admin.js';
import { adminMenuCommands, publicMenuCommands } from './commands.js';
import { createGuardsStore } from '../security/guardsStore.js';
import { createSendLayer } from '../telegram/send.js';
import { insertReferral, planUserUpsert } from '../users/register.js';
import { planInPlaceChannelEdit } from '../giveaways/edit.js';
import { trackEnqueue } from '../queues.js';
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

async function attachChannels(rows) {
  const list = rows ?? [];
  const ids = [...new Set(list.map((r) => r.channel).filter((id) => Number.isInteger(id)))];
  if (ids.length === 0) return list;
  const chRows = (await db.select().from(channels).where(inArray(channels.id, ids)).all()) ?? [];
  const byId = new Map(chRows.map((ch) => [ch.id, ch]));
  return list.map((row) => ({ ...row, channel: byId.get(row.channel) || row.channel }));
}

export async function createPlatformDeps() {
  const guards = createGuardsStore({ cache, kv });
  const send = createSendLayer(api, {
    async onBlocked() {
      // blocked flag is set by callers that have the user id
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
    ownerHasPremium: true,
    superAdminTgIds: SUPER_ADMIN_TG_IDS,
    send,
    floodCmd: (tgId) => guards.flood('cmd', tgId),
    floodCb: (tgId) => guards.flood('cb', tgId),
    claimReferral: (tgId) => guards.claimReferral(tgId),
    answerCb: (params) => api.answerCallbackQuery(params),
    deleteMessage: (chatId, messageId) => api.deleteMessage({ chat_id: chatId, message_id: messageId }),
    async syncChatCommands(user) {
      if (!user || !Number.isFinite(user.tgId)) return;
      const row = await db.select().from(admins).where(eq(admins.tgId, user.tgId)).get();
      const role = resolveAdminRole(user.tgId, row && row.role);
      const lang = user.lang === 'fa' || user.lang === 'ru' ? user.lang : 'en';
      const stamp = `cmdscope:${user.tgId}:${role || 'user'}:${lang}`;
      try {
        if (await kv.get(stamp)) return;
      } catch {
        // cache miss — set commands again
      }
      const commands = role ? adminMenuCommands(lang) : publicMenuCommands(lang);
      await api.setMyCommands({
        commands,
        scope: { type: 'chat', chat_id: user.tgId },
        language_code: lang,
      });
      try {
        await kv.set(stamp, 1, { ttl: 7 * 24 * 60 * 60 });
      } catch {
        // next visit can set commands again
      }
    },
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
    async saveUserTz(tgId, tzOffsetMin) {
      await db.update(users).set({ tzOffsetMin }).where(eq(users.tgId, tgId)).run();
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
      const ids = [...new Set(links.map((l) => l.channelId).filter((id) => Number.isInteger(id)))];
      if (ids.length === 0) return [];
      return (await db.select().from(channels).where(inArray(channels.id, ids)).all()) ?? [];
    },
    async isUserChannelLinked(userId, channelId) {
      const uid = Number(userId);
      const cid = Number(channelId);
      if (!Number.isInteger(uid) || !Number.isInteger(cid)) return false;
      const link = await db
        .select()
        .from(userChannels)
        .where(and(eq(userChannels.userId, uid), eq(userChannels.channelId, cid)))
        .get();
      return Boolean(link);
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
      const writeLinks = async (giveawayId) => {
        await db.delete(giveawayChannels).where(eq(giveawayChannels.giveawayId, giveawayId)).run();
        if (!Array.isArray(required)) return;
        for (const ch of required) {
          if (!ch || !ch.id) continue;
          await db
            .insert(giveawayChannels)
            .values({ giveawayId, channelId: ch.id })
            .run();
        }
      };
      if (existingId) {
        const current = await db.select().from(giveaways).where(eq(giveaways.id, existingId)).get();
        if (!current || current.ownerId !== payload.ownerId || current.status !== 'draft') {
          return current;
        }
        await db
          .update(giveaways)
          .set(row)
          .where(and(eq(giveaways.id, existingId), eq(giveaways.ownerId, payload.ownerId), eq(giveaways.status, 'draft')))
          .run();
        await writeLinks(existingId);
        return { ...current, ...row, id: existingId };
      }
      const inserted = await db.insert(giveaways).values(row).returning().run();
      const created = Array.isArray(inserted) && inserted.length ? inserted[0] : null;
      if (created) await writeLinks(created.id);
      return created;
    },
    async deleteGiveawayDraft(id, ownerId) {
      const gid = Number(id);
      if (!Number.isInteger(gid) || gid <= 0) return false;
      const conds = [eq(giveaways.id, gid), eq(giveaways.status, 'draft')];
      if (ownerId != null) conds.push(eq(giveaways.ownerId, ownerId));
      const result = await db.delete(giveaways).where(and(...conds)).run();
      const deleted = Boolean(result && Number(result.rowsAffected) > 0);
      if (deleted) {
        await db.delete(giveawayChannels).where(eq(giveawayChannels.giveawayId, gid)).run();
      }
      return deleted;
    },
    loadGiveaway(id) {
      return db.select().from(giveaways).where(eq(giveaways.id, id)).get();
    },
    async updateGiveaway(id, patch) {
      await db.update(giveaways).set(patch).where(eq(giveaways.id, id)).run();
    },
    async updateGiveawayWhere(set, where) {
      const conds = [eq(giveaways.id, where.id)];
      if (where.version != null) conds.push(eq(giveaways.version, where.version));
      if (where.ownerId != null) conds.push(eq(giveaways.ownerId, where.ownerId));
      if (Array.isArray(where.statusIn) && where.statusIn.length > 0) {
        conds.push(inArray(giveaways.status, where.statusIn));
      }
      const result = await db.update(giveaways).set(set).where(and(...conds)).run();
      return {
        rowsAffected: result && Number.isInteger(result.rowsAffected) ? result.rowsAffected : 0,
      };
    },
    async listGiveawaysByOwner(ownerId) {
      const rows = (await db.select().from(giveaways).where(eq(giveaways.ownerId, ownerId)).all()) ?? [];
      return attachChannels(rows);
    },
    async listGiveawaysByChannel(channelId) {
      return (await db.select().from(giveaways).where(eq(giveaways.channel, channelId)).all()) ?? [];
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
      return (
        (await db
          .select()
          .from(participants)
          .where(and(eq(participants.giveawayId, giveawayId), eq(participants.userId, userId)))
          .get()) ?? null
      );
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
      return attachChannels(rows);
    },
    async findUserByTgId(tgId) {
      return db.select().from(users).where(eq(users.tgId, tgId)).get();
    },
    async setUserBlocked(id, blocked) {
      await db.update(users).set({ blocked: Boolean(blocked) }).where(eq(users.id, id)).run();
    },
    async forceCancelGiveaway(id) {
      const gid = Number(id);
      if (!Number.isInteger(gid) || gid <= 0) return { cancelled: false };
      const row = await db.select().from(giveaways).where(eq(giveaways.id, gid)).get();
      if (!row) return { cancelled: false };
      const result = await db
        .update(giveaways)
        .set({ status: 'cancelled', updatedAt: unixNow() })
        .where(and(eq(giveaways.id, gid), inArray(giveaways.status, ['scheduled', 'running', 'verifying'])))
        .run();
      if (!(result && Number(result.rowsAffected) > 0)) return { cancelled: false };
      const channel = await db.select().from(channels).where(eq(channels.id, row.channel)).get();
      const owner = await db.select().from(users).where(eq(users.id, row.ownerId)).get();
      const lang = (owner && owner.lang) || 'en';
      if (channel) {
        const post = planInPlaceChannelEdit(
          { ...row, status: 'cancelled' },
          channel,
          { botUsername, cancelled: true, lang },
        );
        if (post.inPlace) {
          try {
            await send.edit(post.chatId, post.messageId, {
              blocks: post.blocks,
              replyMarkup: post.replyMarkup,
              meta: { screen: 'channelPost', lang },
            });
          } catch {
            // channel post edit best-effort after force-cancel
            await kv.incr(KEYS.errKey('forceCancel'), 1);
          }
        }
      }
      await tasks.enqueue('notifyCancelled', { giveawayId: gid, cursor: 0 });
      await trackEnqueue(kv, 'notifyCancelled');
      return { cancelled: true };
    },
    async newJobId() {
      const n = await kv.incr('broadcast:seq', 1);
      return String(n);
    },
    async listBroadcastJobs() {
      const max = Number(await kv.get('broadcast:seq', { consistent: true })) || 0;
      const jobs = [];
      for (let i = max; i >= 1 && i > max - 50 && jobs.length < 10; i -= 1) {
        const job = await kv.get(KEYS.broadcastStateKey(String(i)));
        if (job && !job.done && !job.cancelled) jobs.push({ id: String(i), ...job });
      }
      return jobs;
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
  };
}
