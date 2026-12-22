import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { processCallback, processMessage } from '../../../tgcloud/lib/bot/pipeline.js';
import { LIMITS, KEYS } from '../../../tgcloud/lib/config.js';
import { t } from '../../../tgcloud/lib/i18n/t.js';
import { validateScreen } from '../../../tgcloud/lib/render/screens/catalog.js';
import { renderEditGiveaway, renderLinkTrackers, renderMyGiveaways } from '../../../tgcloud/lib/render/screens/owner.js';
import { renderManageCard } from '../../../tgcloud/lib/render/screens/wizard.js';
import {
  aggregateLinkTrackers,
  authorizeOwner,
  planCancel,
  planLostAdminOnKick,
  planLostAdminRetry,
  planNotifyCancelled,
} from '../../../tgcloud/lib/giveaways/owner.js';
import { giveawayListLabel, pageMyGiveaways } from '../../../tgcloud/lib/giveaways/list.js';
import { isBotLostAdminError, planInPlaceChannelEdit, planOptimisticEdit } from '../../../tgcloud/lib/giveaways/edit.js';
import { validateEdit } from '../../../tgcloud/lib/giveaways/validate.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NOW = 1_800_000_000;
const CHANNEL = { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone' };

function collect(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collect(item, out));
  else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collect(child, out);
  }
  return out;
}

function callbacks(value, out = []) {
  if (Array.isArray(value)) value.forEach((item) => callbacks(item, out));
  else if (value && typeof value === 'object') {
    if (typeof value.callback_data === 'string') out.push(value.callback_data);
    for (const child of Object.values(value)) callbacks(child, out);
  }
  return out;
}

function memoryDeps(extra = {}) {
  const users = new Map();
  let nextId = 1;
  const kvStore = new Map();
  const sent = [];
  const answers = [];
  const audit = [];
  const giveaways = extra.giveaways || [];
  const participants = extra.participants || [];
  const userRows = extra.userRows || {};
  const enqueued = [];

  return {
    stage: 'staging',
    now: () => NOW,
    botUsername: 'staging_giveaway_bot',
    appId: 1,
    kv: {
      async add(key, value) {
        if (kvStore.has(key)) return false;
        kvStore.set(key, value ?? 1);
        return true;
      },
      async incr(key, n) {
        const next = (kvStore.get(key) || 0) + (n || 1);
        kvStore.set(key, next);
        return next;
      },
      async set(key, value) {
        kvStore.set(key, value);
      },
      async get(key) {
        return kvStore.has(key) ? kvStore.get(key) : null;
      },
      async delete(key) {
        return kvStore.delete(key);
      },
    },
    kvStore,
    send: {
      async send(chatId, screen) {
        sent.push({ op: 'send', chatId, screen });
        return { ok: true };
      },
      async edit(chatId, messageId, screen) {
        sent.push({ op: 'edit', chatId, messageId, screen });
        return { ok: true, result: { message_id: messageId } };
      },
    },
    async answerCb(params) {
      answers.push(params);
    },
    async floodCmd() {
      return { blocked: false };
    },
    async floodCb() {
      return { blocked: false };
    },
    async upsertUser(from, opts) {
      const existing = [...users.values()].find((u) => u.tgId === from.id);
      if (existing) return existing;
      const row = {
        id: nextId++,
        tgId: from.id,
        lang: 'en',
        started: Boolean(opts.onStart),
        referredBy: opts.referredBy ?? null,
      };
      users.set(row.id, row);
      return row;
    },
    async saveReferralCode(userId, code) {
      users.get(userId).referralCode = code;
    },
    async loadGiveaway(id) {
      return giveaways.find((g) => g.id === Number(id)) ?? null;
    },
    async listGiveawaysByOwner(ownerId) {
      return giveaways.filter((g) => g.ownerId === ownerId);
    },
    async getChannel() {
      return CHANNEL;
    },
    async listParticipants(giveawayId) {
      return participants.filter((p) => p.giveawayId === giveawayId);
    },
    async loadUser(id) {
      return userRows[id] || userRows[String(id)] || null;
    },
    async updateGiveawayWhere(set, where) {
      const row = giveaways.find((g) => g.id === where.id);
      if (!row) return { rowsAffected: 0 };
      if (where.version != null && row.version !== where.version) return { rowsAffected: 0 };
      if (where.statusIn && !where.statusIn.includes(row.status)) return { rowsAffected: 0 };
      Object.assign(row, set);
      return { rowsAffected: 1 };
    },
    async enqueue(name, input, opts) {
      enqueued.push({ name, input, opts });
    },
    audit,
    users,
    sent,
    answers,
    enqueued,
    ...extra,
  };
}

function gw(over = {}) {
  return {
    id: 1024,
    ownerId: 1,
    channel: 1,
    status: 'running',
    joinBtnText: 'Join',
    joinBtnStyle: 'green',
    winnerCount: 1,
    endCondition: 'by_time',
    endAt: NOW + 3600,
    resultsInChannel: 'separate_post',
    captchaOn: true,
    dailyTokenOn: true,
    friendsOnlyOn: false,
    version: 1,
    participantsCount: 4,
    tokensCount: 8,
    publishedAt: NOW - 10,
    publishedMessageId: 9,
    postText: 'Win a prize',
    postMedia: { type: 'text' },
    createdAt: NOW - 10,
    ...over,
  };
}

describe('source purity', () => {
  test('list/edit/owner never import sdk', () => {
    for (const file of ['list.js', 'edit.js', 'owner.js', 'ownerDispatch.js']) {
      const source = fs.readFileSync(path.join(REPO_ROOT, 'tgcloud/lib/giveaways', file), 'utf8');
      assert.doesNotMatch(source, /from\s+['"]sdk/);
    }
  });
});

describe('F-05 My Giveaways + manage + trackers', () => {
  test('lists running and draft with status indicators, 5 per page', () => {
    const rows = [
      { id: 2860, status: 'running', channel: CHANNEL, participantsCount: 4 },
      { id: 1, status: 'draft', channel: CHANNEL, participantsCount: 0 },
      ...Array.from({ length: 5 }, (_, i) => ({
        id: 10 + i,
        status: 'finished',
        channel: CHANNEL,
        participantsCount: 1,
      })),
    ];
    const page1 = pageMyGiveaways(rows, 1);
    assert.equal(page1.items.length, LIMITS.MY_GIVEAWAYS_PAGE_SIZE);
    assert.equal(page1.hasNext, true);
    const screen = renderMyGiveaways({ lang: 'en' }, { items: rows, page: 1 });
    assert.equal(validateScreen(screen), screen);
    const blob = collect(screen).join('\n');
    assert.match(blob, /🟢 #2860 · @memezone · 4 participants/);
    assert.match(blob, /📝 #1 · @memezone · 0 participants/);
    assert.equal(giveawayListLabel('en', rows[0]).includes('🟢'), true);

    const card = renderManageCard(
      { lang: 'en' },
      { ...rows[0], giveawayId: 2860, tokensCount: 8, winnerCount: 10, endCondition: 'by_time', endAt: NOW },
    );
    assert.equal(validateScreen(card), card);
    const cardText = collect(card).join('\n');
    assert.match(cardText, /All settings/);
    assert.equal(callbacks(card).includes('gw:trackers:2860'), true);

    const empty = renderLinkTrackers({ lang: 'en' }, { giveawayId: 2860, stats: { empty: true } });
    assert.match(collect(empty).join('\n'), /Nobody has joined via a referral/);
    const stats = aggregateLinkTrackers(
      [{ userId: 2 }, { userId: 3 }, { userId: 4 }],
      {
        2: { id: 2, referredBy: 9 },
        3: { id: 3, referredBy: 9 },
        4: { id: 4, referredBy: null },
        9: { id: 9, username: 'alice', firstName: 'Alice' },
      },
    );
    assert.equal(stats.empty, false);
    assert.equal(stats.referredCount, 2);
    assert.equal(stats.referrerCount, 1);
    assert.equal(stats.referrers[0].label, '@alice');
    assert.equal(stats.referrers[0].count, 2);
    const filled = renderLinkTrackers({ lang: 'en' }, { giveawayId: 2860, stats });
    assert.match(collect(filled).join('\n'), /Referred participants: 2/);
  });
});

describe('F-06 edit in place + no friends-only toggle', () => {
  test('button text/colour patch plans in-place channel edit; friends toggle absent', () => {
    const current = gw({ version: 3 });
    const planned = planOptimisticEdit(current, { version: 3, joinBtnText: 'Claim', joinBtnStyle: 'blue' });
    assert.equal(planned.ok, true);
    assert.equal(planned.update.set.version, 4);
    assert.equal(planned.update.where.version, 3);
    const merged = { ...current, ...planned.update.set };
    const post = planInPlaceChannelEdit(merged, CHANNEL, { botUsername: 'bot' });
    assert.equal(post.inPlace, true);
    assert.equal(post.messageId, 9);
    assert.match(post.replyMarkup.inline_keyboard[0][0].text, /Claim/);
    assert.equal(post.replyMarkup.inline_keyboard[0][0].style, 'primary');

    const edit = renderEditGiveaway({ lang: 'en' }, { ...current, giveawayId: 1024, channel: CHANNEL, status: 'running' });
    assert.equal(validateScreen(edit), edit);
    const blob = collect(edit).join('\n');
    assert.match(blob, /The text, picture and button change right in the channel/);
    const cbs = callbacks(edit);
    assert.equal(cbs.some((c) => c.includes('friends')), false);
    const denied = validateEdit(current, { version: 3, friendsOnlyOn: true });
    assert.equal(denied.ok, false);
  });
});

describe('F-10 cancel guarded status', () => {
  test('cancel only while scheduled/running; post notice + notify batch', () => {
    const plan = planCancel(gw(), NOW);
    assert.equal(plan.ok, true);
    assert.deepEqual(plan.where.statusIn, ['scheduled', 'running']);
    assert.equal(plan.set.status, 'cancelled');
    assert.equal(planCancel(gw({ status: 'finished' }), NOW).ok, false);
    const post = planInPlaceChannelEdit(gw({ status: 'cancelled' }), CHANNEL, { cancelled: true, lang: 'en' });
    assert.match(JSON.stringify(post.blocks), /This giveaway was cancelled/);
    const batch = planNotifyCancelled(
      Array.from({ length: 26 }, (_, i) => ({ userId: i + 1 })),
      0,
      25,
    );
    assert.equal(batch.userIds.length, 25);
    assert.equal(batch.nextCursor, 25);
    assert.equal(batch.done, false);
  });
});

describe('F-17 lost-admin ladder', () => {
  test('kick DMs and retries; day 7 auto-cancels; re-add resumes', () => {
    const kick = planLostAdminOnKick({
      giveaways: [gw(), gw({ id: 2, status: 'draft' })],
      nowUnix: NOW,
    });
    assert.equal(kick.actions.length, 1);
    assert.equal(kick.actions[0].dm, true);
    assert.equal(kick.actions[0].enqueueRetry.task, 'retryLostAdmin');
    const resume = planLostAdminRetry({ giveaway: gw(), kvState: { firstAt: NOW }, nowUnix: NOW + 10, isBotAdmin: true });
    assert.equal(resume.action, 'resume');
    const retry = planLostAdminRetry({
      giveaway: gw(),
      kvState: { firstAt: NOW, lastDmAt: NOW },
      nowUnix: NOW + 86400,
      isBotAdmin: false,
    });
    assert.equal(retry.action, 'retry');
    assert.equal(retry.dm, true);
    const cancel = planLostAdminRetry({
      giveaway: gw(),
      kvState: { firstAt: NOW - LIMITS.LOST_ADMIN_DAYS * 86400 },
      nowUnix: NOW,
      isBotAdmin: false,
    });
    assert.equal(cancel.action, 'cancel');
    assert.equal(cancel.set.status, 'cancelled');
    assert.equal(isBotLostAdminError({ code: 403, description: 'bot is not a member of the chat' }), true);
    assert.equal(KEYS.lostAdminKey(1024), 'lostadmin:1024');
  });
});

describe('H-06 non-owner gw:cancel:1024', () => {
  test('shows not your giveaway, no audit, giveaway unchanged', async () => {
    const row = gw({ ownerId: 99 });
    const deps = memoryDeps({ giveaways: [row] });
    await processMessage(
      {
        message_id: 1,
        chat: { id: 901, type: 'private' },
        from: { id: 901, first_name: 'P' },
        text: '/start',
      },
      deps,
    );
    const result = await processCallback(
      {
        id: 'q',
        from: { id: 901, first_name: 'P' },
        message: { chat: { id: 901 }, message_id: 1 },
        data: 'gw:cancel:1024',
      },
      deps,
    );
    assert.equal(result.screen, 'notYourGiveaway');
    assert.match(JSON.stringify(result.blocks), /doesn't belong to you/);
    assert.equal(result.denied, true);
    assert.equal(result.audit, false);
    assert.equal(deps.audit.length, 0);
    assert.equal(row.status, 'running');
    assert.equal(authorizeOwner(row, 1).ok, false);
  });
});

describe('owner cancel happy path', () => {
  test('owner confirmCancel flips status and edits the channel post', async () => {
    const row = gw({ ownerId: 1 });
    const deps = memoryDeps({ giveaways: [row] });
    await processMessage(
      {
        message_id: 1,
        chat: { id: 1, type: 'private' },
        from: { id: 1, first_name: 'O' },
        text: '/start',
      },
      deps,
    );
    const result = await processCallback(
      {
        id: 'q',
        from: { id: 1, first_name: 'O' },
        message: { chat: { id: 1 }, message_id: 2 },
        data: 'gw:confirmCancel:1024',
      },
      deps,
    );
    assert.equal(result.cancelled, true);
    assert.equal(row.status, 'cancelled');
    assert.equal(deps.enqueued.some((e) => e.name === 'notifyCancelled'), true);
    assert.equal(deps.sent.some((s) => s.op === 'edit'), true);
  });
});
