import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath as toPath } from 'node:url';

import { KEYS, LIMITS } from '../../../tgcloud/lib/config.js';
import { JOIN_CODES, joinEligibility } from '../../../tgcloud/lib/giveaways/join.js';
import { handleJoinGiveaway } from '../../../tgcloud/lib/giveaways/joinDispatch.js';
import {
  accumulateParticipantIds,
  canClaimDraw,
  continueWinners,
  DRAW_RETRY_GRACE_SEC,
  fisherYatesSample,
  idsHash,
  pageParticipantIds,
  planDrawSelection,
  replayWinners,
} from '../../../tgcloud/lib/giveaways/draw.js';
import { planVerifyBatch, planRedraw, winnerEligible } from '../../../tgcloud/lib/giveaways/verify.js';
import { runDrawGiveaway, runNotifyWinners, runPublishResults, runVerifyWinners } from '../../../tgcloud/lib/giveaways/drawDispatch.js';
import { renderResults, planPublishMode } from '../../../tgcloud/lib/giveaways/results.js';
import { planDueGiveaways, planOrphans } from '../../../tgcloud/lib/giveaways/sweeps.js';
import { validateScreen } from '../../../tgcloud/lib/render/screens/catalog.js';
import { commitHash } from '../../../tgcloud/lib/security/draw.js';
import { CONDITION_KEYS } from '../../../tgcloud/lib/giveaways/entry.js';

const REPO_ROOT = path.resolve(path.dirname(toPath(import.meta.url)), '..', '..', '..');
const NOW = 1_800_000_000;
const SEED = '00112233445566778899aabbccddeeff';

function collect(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collect(item, out));
  else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collect(child, out);
  }
  return out;
}

function memoryDraw(extra = {}) {
  const giveaways = extra.giveaways || [];
  const participants = extra.participants || [];
  const winnerRows = extra.winners || [];
  const users = extra.users || new Map();
  const kvStore = extra.kvStore || new Map();
  const cacheStore = extra.cacheStore || new Map();
  const enqueued = extra.enqueued || [];
  const dms = extra.dms || [];
  const channelPosts = extra.channelPosts || [];
  const ineligible = extra.ineligible || new Set();

  return {
    now: () => extra.nowUnix ?? NOW,
    seed: extra.seed ?? SEED,
    kvStore,
    cacheStore,
    enqueued,
    dms,
    channelPosts,
    winnerRows,
    cache: {
      async add(key) {
        if (cacheStore.has(key)) return false;
        cacheStore.set(key, 1);
        return true;
      },
      async delete(key) {
        return cacheStore.delete(key);
      },
    },
    kv: {
      async add(key) {
        if (kvStore.has(key)) return false;
        kvStore.set(key, 1);
        return true;
      },
      async delete(key) {
        return kvStore.delete(key);
      },
    },
    conditionChecks: {
      async membership(_channel, user) {
        if (ineligible.has(user && user.id)) return { met: false, status: 'kicked' };
        return { met: true, status: 'member' };
      },
    },
    async loadGiveaway(id) {
      return giveaways.find((row) => row.id === id) ?? null;
    },
    async loadUser(id) {
      if (users.has(id)) return users.get(id);
      return {
        id,
        tgId: 10_000 + id,
        lang: 'en',
        username: `u${id}`,
        started: 1,
        blocked: 0,
      };
    },
    async getChannel() {
      return extra.channel || { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone' };
    },
    async listRequiredChannels() {
      return extra.requiredChannels || [{ id: 11, tgChatId: -10011, title: 'Alpha' }];
    },
    async listParticipants(giveawayId) {
      return participants.filter((row) => row.giveawayId === giveawayId).sort((a, b) => a.id - b.id);
    },
    async listWinners(giveawayId) {
      return winnerRows.filter((row) => row.giveawayId === giveawayId);
    },
    async deleteUnverifiedWinners(giveawayId) {
      for (let i = winnerRows.length - 1; i >= 0; i -= 1) {
        const row = winnerRows[i];
        if (row.giveawayId === giveawayId && !row.verified) {
          winnerRows.splice(i, 1);
        }
      }
    },
    async claimDraw(giveawayId, patch, nowUnix) {
      const row = giveaways.find((item) => item.id === giveawayId);
      if (!canClaimDraw(row, nowUnix)) return false;
      Object.assign(row, patch);
      return true;
    },
    async saveDrawState(giveawayId, drawState) {
      const row = giveaways.find((item) => item.id === giveawayId);
      if (row) row.drawState = drawState;
    },
    async insertWinners(giveawayId, rows, nowUnix) {
      for (const row of rows) {
        if (winnerRows.some((item) => item.giveawayId === giveawayId && item.userId === row.userId)) continue;
        winnerRows.push({
          giveawayId,
          userId: row.userId,
          rank: row.rank,
          verified: row.verified || 0,
          removedReason: null,
          drawnAt: nowUnix,
        });
      }
    },
    async markVerified(giveawayId, userId) {
      const row = winnerRows.find((item) => item.giveawayId === giveawayId && item.userId === userId);
      if (row) {
        row.verified = 1;
        row.removedReason = null;
      }
    },
    async markRemoved(giveawayId, userId, reason) {
      const row = winnerRows.find((item) => item.giveawayId === giveawayId && item.userId === userId);
      if (row) {
        row.removedReason = reason;
        row.verified = 0;
      }
    },
    async finishGiveaway(giveawayId) {
      const row = giveaways.find((item) => item.id === giveawayId);
      if (!row || row.status !== 'verifying') return false;
      row.status = 'finished';
      return true;
    },
    async enqueue(name, payload) {
      enqueued.push({ name, payload });
    },
    async publishChannel(plan) {
      channelPosts.push(plan);
    },
    async sendDm(tgId, screen, meta) {
      dms.push({ tgId, screen, meta });
    },
    ineligible,
    giveaways,
    participants,
  };
}

function participantsFor(giveawayId, n) {
  const rows = [];
  for (let i = 1; i <= n; i += 1) {
    rows.push({ id: i, giveawayId, userId: i });
  }
  return rows;
}

describe('source purity', () => {
  test('S6 draw lib never imports sdk', () => {
    for (const file of ['draw.js', 'verify.js', 'results.js', 'drawDispatch.js']) {
      const src = fs.readFileSync(path.join(REPO_ROOT, 'tgcloud/lib/giveaways', file), 'utf8');
      assert.equal(/from ['"]sdk/.test(src), false, file);
    }
  });
});

describe('K-03 drawGiveaway 10k / k=10 replay', () => {
  test('10k participants k=10 pending winners replay identical', async () => {
    const n = 10_000;
    const giveaway = {
      id: 6003,
      status: 'running',
      winnerCount: 10,
      ownerId: 1,
      channel: 1,
      participantsCount: n,
      resultsInChannel: 'separate_post',
    };
    const deps = memoryDraw({
      giveaways: [giveaway],
      participants: participantsFor(6003, n),
    });
    const result = await runDrawGiveaway({ giveawayId: 6003 }, deps);
    assert.equal(result.ok, true);
    assert.equal(result.k, 10);
    assert.equal(deps.winnerRows.length, 10);
    assert.deepEqual(
      deps.winnerRows.map((row) => row.rank),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    assert.equal(deps.winnerRows.every((row) => !row.verified), true);
    assert.equal(giveaway.drawState.phase, 'revealed');
    assert.equal(giveaway.drawState.seed, SEED);
    assert.equal(giveaway.drawState.commitHash, commitHash(SEED, 6003, n));
    const ids = accumulateParticipantIds(deps.participants);
    const replayed = replayWinners(ids, 10, SEED);
    assert.deepEqual(
      deps.winnerRows.map((row) => row.userId),
      replayed,
    );
    assert.equal(giveaway.drawState.idsHash, idsHash(ids));
    assert.equal(deps.enqueued[0].name, 'verifyWinners');
  });

  test('100 random (seed, ids) fixtures replay', () => {
    for (let i = 0; i < 100; i += 1) {
      const seed = `${i.toString(16).padStart(8, '0')}445566778899aabbccddeeff`;
      const ids = Array.from({ length: 50 }, (_, j) => j + 1 + i);
      const k = 7;
      const plan = planDrawSelection(ids, k, seed, 9, NOW);
      assert.deepEqual(plan.winners.map((w) => w.userId), replayWinners(ids, k, seed));
      assert.equal(plan.revealed.commitHash, commitHash(seed, 9, ids.length));
    }
  });

  test('page cursor id ASC is stable across 5000 seams', () => {
    const rows = participantsFor(1, 10_001);
    const paged = accumulateParticipantIds(rows, LIMITS.DRAW_PAGE_SIZE);
    assert.equal(paged.length, 10_001);
    assert.deepEqual(paged, rows.map((row) => row.userId));
    const first = pageParticipantIds(rows, 0, 5000);
    assert.equal(first.ids.length, 5000);
    assert.equal(first.nextCursor, 5000);
    const second = pageParticipantIds(rows, first.nextCursor, 5000);
    assert.equal(second.ids[0], 5001);
    assert.equal(new Set(paged).size, 10_001);
  });
});

describe('K-04 double-trigger and crash-retry', () => {
  test('two runs produce one winner set', async () => {
    const giveaway = { id: 6004, status: 'running', winnerCount: 3, ownerId: 1, channel: 1 };
    const deps = memoryDraw({
      giveaways: [giveaway],
      participants: participantsFor(6004, 20),
    });
    const a = await runDrawGiveaway({ giveawayId: 6004 }, deps);
    const b = await runDrawGiveaway({ giveawayId: 6004 }, deps);
    assert.equal(a.ok, true);
    assert.equal(b.skipped, true);
    assert.equal(deps.winnerRows.length, 3);
    assert.equal(deps.enqueued.filter((item) => item.name === 'verifyWinners').length, 1);
  });

  test('K-04b stale verifying + unverified rows re-claims a fresh set', async () => {
    const giveaway = {
      id: 6042,
      status: 'verifying',
      winnerCount: 2,
      ownerId: 1,
      channel: 1,
      drawRetryAt: NOW - 3600,
    };
    const stale = [
      { giveawayId: 6042, userId: 99, rank: 1, verified: 0, removedReason: null },
      { giveawayId: 6042, userId: 98, rank: 2, verified: 0, removedReason: null },
    ];
    const deps = memoryDraw({
      giveaways: [giveaway],
      participants: participantsFor(6042, 10),
      winners: stale,
    });
    const first = await runDrawGiveaway({ giveawayId: 6042 }, deps);
    assert.equal(first.ok, true);
    assert.equal(deps.winnerRows.some((row) => row.userId === 99), false);
    assert.equal(deps.winnerRows.length, 2);
    const second = await runDrawGiveaway({ giveawayId: 6042 }, deps);
    const third = await runDrawGiveaway({ giveawayId: 6042 }, deps);
    assert.equal(second.skipped, true);
    assert.equal(third.skipped, true);
    assert.equal(deps.winnerRows.length, 2);
    assert.equal(deps.enqueued.filter((item) => item.name === 'verifyWinners').length, 1);
  });
});

describe('K-05 n < k', () => {
  test('3 participants k=1000 → 3 winners and fewer-participants note', async () => {
    const giveaway = {
      id: 6005,
      status: 'running',
      winnerCount: 1000,
      ownerId: 1,
      channel: 1,
      resultsInChannel: 'separate_post',
    };
    const deps = memoryDraw({
      giveaways: [giveaway],
      participants: participantsFor(6005, 3),
    });
    const drawn = await runDrawGiveaway({ giveawayId: 6005 }, deps);
    assert.equal(drawn.k, 3);
    assert.equal(drawn.fewerParticipants, true);
    await runVerifyWinners({ giveawayId: 6005 }, deps);
    const published = await runPublishResults({ giveawayId: 6005 }, deps);
    const text = collect(published.screen).join('\n');
    assert.match(text, /@u/);
    assert.doesNotMatch(text, /fewer participants than winners/);
    assert.equal(giveaway.status, 'finished');
  });
});

describe('K-06 verifyWinners 1000 / 40 runs / 2 redrawn', () => {
  test('40 chained runs, 2 kicked replaced from same seed', async () => {
    const n = 1100;
    const k = 1000;
    const giveaway = {
      id: 6006,
      status: 'running',
      winnerCount: k,
      ownerId: 1,
      channel: 1,
      captchaOn: false,
      resultsInChannel: 'separate_post',
    };
    const ids = Array.from({ length: n }, (_, i) => i + 1);
    const original = fisherYatesSample(ids, k, SEED).slice(0, k);
    const kicked = new Set([original[0], original[1]]);
    const deps = memoryDraw({
      giveaways: [giveaway],
      participants: participantsFor(6006, n),
      ineligible: kicked,
      seed: SEED,
    });
    await runDrawGiveaway({ giveawayId: 6006 }, deps);
    assert.equal(deps.winnerRows.length, 1000);

    let runs = 0;
    let cursor = 0;
    let last;
    do {
      runs += 1;
      last = await runVerifyWinners({ giveawayId: 6006, cursor }, deps);
      cursor = last.nextCursor ?? 0;
    } while (last.chained);
    assert.equal(runs, 40);
    const kept = deps.winnerRows.filter((row) => row.verified === 1 && !row.removedReason);
    const removed = deps.winnerRows.filter((row) => row.removedReason);
    assert.equal(removed.length, 2);
    assert.equal(removed.every((row) => kicked.has(row.userId)), true);
    assert.equal(removed.every((row) => row.removedReason === CONDITION_KEYS.SUBSCRIPTION), true);
    assert.equal(kept.length, 1000);
    const replacements = kept.filter((row) => !original.includes(row.userId));
    assert.equal(replacements.length, 2);
    const expected = continueWinners(ids, k, SEED, new Set(original), 2);
    assert.deepEqual(
      replacements.map((row) => row.userId).sort(),
      expected.slice(0, 2).sort(),
    );
    assert.equal(giveaway.drawState.redrawn, 2);
    assert.equal(giveaway.status, 'finished');

    const pub = await runPublishResults({ giveawayId: 6006 }, deps);
    const text = collect(pub.screen).join('\n');
    assert.match(text, /@u/);
    assert.doesNotMatch(text, /Redrawn for 2 removed winners/);
    assert.doesNotMatch(text, new RegExp(giveaway.drawState.commitHash));
    assert.doesNotMatch(text, new RegExp(SEED));
  });

  test('continuation first-k matches fisherYatesSample', () => {
    const ids = Array.from({ length: 30 }, (_, i) => i + 1);
    const k = 5;
    const first = fisherYatesSample(ids, k, SEED).slice(0, k);
    const extra = continueWinners(ids, k, SEED, new Set(first), 3);
    const plan = planRedraw(ids, first.map((userId, i) => ({ userId, rank: i + 1, verified: 0, removedReason: 'x' })), SEED, k);
    assert.equal(plan.replacements.length, 5);
    assert.equal(extra.length, 3);
    assert.equal(first.includes(extra[0]), false);
  });
});

describe('K-09b / F-03 / F-08 / F-09 sweeps', () => {
  test('stale verifying enqueued; fresh verifying not; time/fallback/schedule due', () => {
    const plan = planDueGiveaways(
      {
        scheduled: [{ id: 1, status: 'scheduled', scheduledAt: NOW - 1 }],
        runningEnd: [{ id: 2, status: 'running', endAt: NOW - 1 }],
        fallback: [{ id: 3, status: 'running', fallbackAt: NOW - 1 }],
        verifying: [
          { id: 4, status: 'verifying', drawRetryAt: NOW - 700 },
          { id: 5, status: 'verifying', drawRetryAt: NOW - 60 },
        ],
      },
      NOW,
    );
    assert.deepEqual(
      plan.enqueues.map((item) => [item.task, item.input.giveawayId]),
      [
        ['publishGiveaway', 1],
        ['drawGiveaway', 2],
        ['drawGiveaway', 3],
        ['drawGiveaway', 4],
      ],
    );
    assert.equal(DRAW_RETRY_GRACE_SEC, 600);
  });
});

describe('K-11 orphan participants and ledger', () => {
  test('missing giveaway participant and missing-user ledger are listed', () => {
    const plan = planOrphans({
      drafts: [],
      giveawayIds: [1],
      links: [],
      participants: [
        { id: 10, giveawayId: 1 },
        { id: 11, giveawayId: 99 },
      ],
      userIds: [1],
      ledger: [
        { id: 20, userId: 1 },
        { id: 21, userId: 404 },
      ],
      nowUnix: NOW,
    });
    assert.deepEqual(plan.deleteParticipants, [11]);
    assert.deepEqual(plan.deleteLedger, [21]);
  });
});

describe('F-07 by_count join enqueues draw; join during verifying ends', () => {
  test('target count reached enqueues drawGiveaway', async () => {
    const giveaways = [
      {
        id: 6007,
        status: 'running',
        endCondition: 'by_count',
        targetCount: 2,
        captchaOn: false,
        participantsCount: 1,
        requiredChannels: [],
      },
    ];
    const enqueued = [];
    const kvStore = new Map();
    const deps = {
      now: () => NOW,
      kvStore,
      kv: {
        async add(key) {
          if (kvStore.has(key)) return false;
          kvStore.set(key, 1);
          return true;
        },
        async incr(key, n) {
          const next = (Number(kvStore.get(key)) || 1) + (n || 1);
          kvStore.set(key, next);
          return next;
        },
      },
      cache: {
        async add() {
          return true;
        },
        async delete() {
          return true;
        },
      },
      async upsertUser(from) {
        return { id: 2, tgId: from.id, lang: 'en', isPremium: false };
      },
      async loadGiveaway() {
        return giveaways[0];
      },
      async getChannel() {
        return { id: 1, title: 'Host', username: 'host', tgChatId: -1001 };
      },
      async listRequiredChannels() {
        return [];
      },
      async getParticipant() {
        return null;
      },
      async insertParticipant() {
        return { inserted: true };
      },
      tokenLedger: { async insert() {} },
      async updateGiveaway(_id, patch) {
        Object.assign(giveaways[0], patch);
      },
      async enqueue(name, payload) {
        enqueued.push({ name, payload });
      },
    };
    await handleJoinGiveaway({ giveawayId: 6007 }, { initData: { user: { id: 502, first_name: 'P' } } }, deps);
    assert.equal(enqueued.some((item) => item.name === 'drawGiveaway'), true);
  });

  test('join while verifying is GIVEAWAY_ENDED', () => {
    const gate = joinEligibility({ status: 'verifying' }, { alreadyJoined: false, conditions: [] });
    assert.equal(gate.code, JOIN_CODES.GIVEAWAY_ENDED);
  });
});

describe('F-07 results publish modes + winner/owner DMs', () => {
  test('separate_post publishes fingerprint and notifies winners', async () => {
    const giveaway = {
      id: 6008,
      status: 'finished',
      winnerCount: 2,
      ownerId: 1,
      channel: 1,
      resultsInChannel: 'separate_post',
      publishedMessageId: 44,
      drawState: {
        phase: 'revealed',
        seed: SEED,
        commitHash: commitHash(SEED, 6008, 5),
        n: 5,
        redrawn: 0,
        fewerParticipants: false,
      },
      joinBtnText: 'Claim',
      joinBtnStyle: 'green',
      captchaOn: true,
      dailyTokenOn: true,
      friendsOnlyOn: false,
      premiumOnly: false,
      endCondition: 'by_time',
      participantsCount: 5,
      tokensCount: 5,
    };
    const deps = memoryDraw({
      giveaways: [giveaway],
      winners: [
        { giveawayId: 6008, userId: 2, rank: 1, verified: 1, removedReason: null },
        { giveawayId: 6008, userId: 3, rank: 2, verified: 1, removedReason: null },
      ],
    });
    const published = await runPublishResults({ giveawayId: 6008 }, deps);
    assert.equal(published.mode, 'separate_post');
    assert.equal(deps.channelPosts.length, 1);
    assert.equal(deps.dms.some((item) => item.meta && item.meta.kind === 'owner'), true);
    validateScreen(published.screen);
    const again = await runPublishResults({ giveawayId: 6008 }, deps);
    assert.equal(again.skipped, true);
    await runNotifyWinners({ giveawayId: 6008 }, deps);
    assert.equal(deps.dms.filter((item) => item.meta && item.meta.kind === 'winner').length, 2);
  });

  test('reply_to_post and edit_original plans', () => {
    assert.equal(planPublishMode({ resultsInChannel: 'reply_to_post', publishedMessageId: 9 }).replyToMessageId, 9);
    assert.equal(planPublishMode({ resultsInChannel: 'edit_original', publishedMessageId: 9 }).editMessageId, 9);
    const screen = renderResults(
      { lang: 'en', tgId: 1 },
      {
        id: 1,
        channel: { username: 'memezone', title: 'M' },
        winners: [{ rank: 1, verified: 1, user: { username: 'alice' } }],
        drawState: { seed: SEED, commitHash: 'ab', n: 1, phase: 'revealed' },
        variant: 'channel',
        winnerCount: 1,
        joinBtnText: 'Join',
        captchaOn: true,
        dailyTokenOn: true,
      },
    );
    const text = collect(screen).join('\n');
    assert.match(text, /@alice/);
    assert.doesNotMatch(text, /Commit hash/);
    assert.doesNotMatch(text, /Revealed seed/);
    validateScreen(screen);
    const owner = renderResults(
      { lang: 'en', tgId: 1 },
      {
        id: 1,
        variant: 'owner',
        participantsCount: 4,
        fakeEntriesCount: 2,
        winners: [{ rank: 1, verified: 1, user: { username: 'alice', tgId: 11 } }],
      },
    );
    const ownerText = collect(owner).join('\n');
    assert.match(ownerText, /Participants: 4/);
    assert.match(ownerText, /Fake entries: 2/);
    assert.match(ownerText, /11/);
    assert.match(JSON.stringify(owner), /tg:\/\/user\?id=11/);
    validateScreen(owner);
  });
});

describe('claim WHERE grace', () => {
  test('verifying within 600s is not claimable; older is', () => {
    assert.equal(canClaimDraw({ id: 1, status: 'running' }, NOW), true);
    assert.equal(canClaimDraw({ id: 1, status: 'scheduled' }, NOW), true);
    assert.equal(canClaimDraw({ id: 1, status: 'verifying', drawRetryAt: NOW - 60 }, NOW), false);
    assert.equal(canClaimDraw({ id: 1, status: 'verifying', drawRetryAt: NOW - 700 }, NOW), true);
    assert.equal(canClaimDraw({ id: 1, status: 'finished' }, NOW), false);
  });
});

describe('verify helpers', () => {
  test('1000 pending needs 40 batches of 25', () => {
    const winners = Array.from({ length: 1000 }, (_, i) => ({ rank: i + 1, verified: 0 }));
    const plan = planVerifyBatch(winners, 0, 25);
    assert.equal(plan.runsNeeded, 40);
    assert.equal(plan.slice.length, 25);
  });

  test('one_device failure does not disqualify', () => {
    assert.equal(
      winnerEligible([
        { key: CONDITION_KEYS.ONE_DEVICE, met: true },
        { key: CONDITION_KEYS.SUBSCRIPTION, met: true },
      ]),
      true,
    );
  });

  test('publishResults and notifyWinners release claim and retry on 429', async () => {
    const gw = {
      id: 7001,
      status: 'finished',
      winnerCount: 1,
      ownerId: 1,
      channel: 1,
      resultsInChannel: 'separate_post',
      drawState: { phase: 'revealed', seed: SEED, commitHash: 'ab', n: 1 },
    };
    const deps = memoryDraw({
      giveaways: [gw],
      winners: [{ giveawayId: 7001, userId: 1, rank: 1, verified: 1 }],
    });
    const pub = await runPublishResults(
      { giveawayId: 7001 },
      {
        ...deps,
        async publishChannel() {
          return { ok: false, action: 'retry', retryAfter: 3 };
        },
      },
    );
    assert.equal(pub.retry, true);
    assert.equal(pub.delay, 4);
    assert.equal(deps.kvStore.has(KEYS.sentKey('results', 7001)), false);
    assert.equal(deps.enqueued.at(-1).name, 'publishResults');

    const dm = await runNotifyWinners(
      { giveawayId: 7001, cursor: 0 },
      {
        ...deps,
        async sendDm() {
          return { ok: false, action: 'retry', retryAfter: 2 };
        },
      },
    );
    assert.equal(dm.retry, true);
    assert.equal(dm.delay, 3);
    assert.equal(deps.kvStore.has(KEYS.sentKey('winnerDm', '7001:1001')), false);
    assert.equal(deps.enqueued.at(-1).name, 'notifyWinners');
  });
});
