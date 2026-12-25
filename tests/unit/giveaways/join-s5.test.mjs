import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { processCallback, processMessage } from '../../../tgcloud/lib/bot/pipeline.js';
import { LIMITS, KEYS, miniAppJoinUrl } from '../../../tgcloud/lib/config.js';
import { validateScreen } from '../../../tgcloud/lib/render/screens/catalog.js';
import { renderConditionsScreen } from '../../../tgcloud/lib/render/screens/conditions.js';
import { CONDITION_KEYS } from '../../../tgcloud/lib/giveaways/entry.js';
import {
  JOIN_CODES,
  captchaStoreKeys,
  evaluateCaptcha,
  joinEligibility,
  newCaptchaChallenge,
  publicGiveaway,
  taskChecklist,
} from '../../../tgcloud/lib/giveaways/join.js';
import {
  handleClaimDailyToken,
  handleGetGiveaway,
  handleJoinGiveaway,
  handleVerifyTask,
} from '../../../tgcloud/lib/giveaways/joinDispatch.js';
import { localCalendarDate } from '../../../tgcloud/lib/users/timezone.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NOW = 1_800_000_000;
const CH_A = { id: 11, tgChatId: -10011, title: 'Alpha', username: 'alpha', isBotAdmin: true };
const CH_B = { id: 22, tgChatId: -10022, title: 'Beta', username: 'beta', isBotAdmin: true };

function collect(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collect(item, out));
  else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collect(child, out);
  }
  return out;
}

function memoryJoinDeps(extra = {}) {
  const users = new Map();
  let nextId = 1;
  const kvStore = extra.kvStore || new Map();
  const cacheStore = extra.cacheStore || new Map();
  const participants = extra.participants || [];
  const ledger = [];
  const giveaways = extra.giveaways || [];
  const chatMembers = extra.chatMembers || {};
  const getChatMemberCalls = [];
  const sentMessages = [];
  const depsRef = { sentMessages };

  return {
    now: () => extra.nowUnix ?? NOW,
    appId: 9201387978,
    botUsername: 'staging_giveaway_bot',
    kvStore,
    cacheStore,
    ledger,
    participants,
    getChatMemberCalls,
    kv: {
      async add(key, value, _opts) {
        if (kvStore.has(key)) return false;
        kvStore.set(key, value ?? 1);
        return true;
      },
      async incr(key, n) {
        const next = (Number(kvStore.get(key)) || 0) + (n || 1);
        kvStore.set(key, next);
        return next;
      },
      async get(key) {
        return kvStore.has(key) ? kvStore.get(key) : null;
      },
      async set(key, value) {
        kvStore.set(key, value);
      },
      async delete(key) {
        return kvStore.delete(key);
      },
    },
    cache: {
      async get(key) {
        return cacheStore.has(key) ? cacheStore.get(key) : null;
      },
      async set(key, value) {
        cacheStore.set(key, value);
      },
      async add(key, value) {
        if (cacheStore.has(key)) return false;
        cacheStore.set(key, value ?? 1);
        return true;
      },
      async delete(key) {
        return cacheStore.delete(key);
      },
    },
    tokenLedger: {
      async insert(row) {
        ledger.push(row);
      },
    },
    sentMessages,
    api: {
      async getChatMember(params) {
        getChatMemberCalls.push(params);
        const hit = chatMembers[`${params.user_id}:${params.chat_id}`];
        if (!hit) return { status: 'left' };
        return hit;
      },
      async sendMessage(params) {
        depsRef.sentMessages.push(params);
        return { message_id: depsRef.sentMessages.length };
      },
    },
    async upsertUser(from) {
      const existing = [...users.values()].find((u) => u.tgId === from.id);
      if (existing) return existing;
      const row = {
        id: nextId++,
        tgId: from.id,
        lang: from.language_code === 'fa' || from.language_code === 'ru' ? from.language_code : 'en',
        tzOffsetMin: 0,
        isPremium: Boolean(from.is_premium),
        referredBy: null,
        referralCode: 'aaaaaa',
      };
      users.set(row.id, row);
      return row;
    },
    async loadGiveaway(id) {
      return giveaways.find((g) => g.id === Number(id)) ?? null;
    },
    async getChannel() {
      return extra.hostChannel || { id: 1, title: 'Host', username: 'host', tgChatId: -1001 };
    },
    async listRequiredChannels(id) {
      const g = giveaways.find((row) => row.id === Number(id));
      return (g && g.requiredChannels) || [];
    },
    async getParticipant(giveawayId, userId) {
      return participants.find((p) => p.giveawayId === giveawayId && p.userId === userId) || null;
    },
    async insertParticipant(row) {
      if (participants.some((p) => p.giveawayId === row.giveawayId && p.userId === row.userId)) {
        return { inserted: false };
      }
      participants.push(row);
      return { inserted: true };
    },
    async updateGiveaway(id, patch) {
      const g = giveaways.find((row) => row.id === id);
      if (g) Object.assign(g, patch);
    },
    async enqueue() {},
    users,
    ...extra,
  };
}

function runningGw(over = {}) {
  return {
    id: 2908,
    status: 'running',
    captchaOn: false,
    premiumOnly: false,
    friendsOnlyOn: false,
    dailyTokenOn: true,
    participantsCount: 0,
    tokensCount: 0,
    publishedMessageId: 9,
    requiredChannels: [CH_A, CH_B],
    channel: { id: 1, title: 'Details MemeZone', username: 'memezone', tgChatId: -1001 },
    ...over,
  };
}

function ctx(over = {}) {
  return { initData: { user: { id: 501, first_name: 'P', language_code: 'en', is_premium: false }, ...over.initData } };
}

describe('source purity', () => {
  test('join modules never import sdk', () => {
    for (const file of ['join.js', 'joinDispatch.js']) {
      const source = fs.readFileSync(path.join(REPO_ROOT, 'tgcloud/lib/giveaways', file), 'utf8');
      assert.doesNotMatch(source, /from\s+['"]sdk/);
    }
  });
});

describe('H-02 / F-04 conditions screen', () => {
  test('/start gw_<id> shows title, blockquote, ❌/✅, subscribe, join web_app, check again, open post', async () => {
    const gw = runningGw({ captchaOn: true });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    deps.send = {
      async send(_c, screen) {
        return { ok: true, screen };
      },
      async edit() {
        return { ok: true };
      },
    };
    deps.floodCmd = async () => ({ blocked: false });
    deps.floodCb = async () => ({ blocked: false });
    deps.claimReferral = async () => true;
    deps.saveReferralCode = async () => {};
    const result = await processMessage(
      {
        message_id: 1,
        chat: { id: 501, type: 'private' },
        from: { id: 501, first_name: 'P', language_code: 'en' },
        text: '/start gw_2908',
      },
      deps,
    );
    assert.equal(result.screen, 'conditions');
    const blob = collect(result.blocks).join('\n');
    assert.match(blob, /🎟 Giveaway #2908 in «@memezone»/);
    assert.match(blob, /Meet the conditions below and tap «Join»/);
    assert.match(blob, /❌/);
    assert.match(blob, /✅/);
    assert.match(blob, /One device, one entry/);
    const kb = result.replyMarkup.inline_keyboard;
    const urls = kb.flat();
    assert.equal(
      urls.filter((b) => b.url && String(b.url).includes('t.me/alpha')).length,
      1,
    );
    assert.equal(
      urls.filter((b) => b.url && String(b.url).includes('t.me/beta')).length,
      1,
    );
    const join = urls.find((b) => b.web_app);
    assert.ok(join);
    assert.equal(join.web_app.url, miniAppJoinUrl(9201387978, 2908));
    assert.match(join.web_app.url, /\?gw=2908$/);
    assert.equal(urls.some((b) => b.callback_data === 'gw:check:2908'), true);
    assert.equal(urls.some((b) => b.url && String(b.url).includes('memezone/9')), true);

    const screen = renderConditionsScreen(
      { lang: 'en', tgId: 1 },
      {
        appId: 9201387978,
        giveaway: gw,
        conditions: [
          { key: CONDITION_KEYS.SUBSCRIPTION, met: false, channel: CH_A },
          { key: CONDITION_KEYS.ONE_DEVICE, met: true },
        ],
        postUrl: 'https://t.me/memezone/9',
      },
    );
    assert.equal(validateScreen(screen), screen);
  });

  test('Check again invalidates subs memo', async () => {
    const gw = runningGw();
    const cacheStore = new Map();
    const deleted = [];
    const deps = memoryJoinDeps({ giveaways: [gw], cacheStore });
    const innerDelete = deps.cache.delete.bind(deps.cache);
    deps.cache.delete = async (key) => {
      deleted.push(key);
      return innerDelete(key);
    };
    deps.send = { async send() { return { ok: true }; }, async edit() { return { ok: true }; } };
    deps.floodCb = async () => ({ blocked: false });
    deps.floodCmd = async () => ({ blocked: false });
    deps.claimReferral = async () => true;
    deps.saveReferralCode = async () => {};
    deps.answerCb = async () => {};
    await processMessage(
      {
        message_id: 1,
        chat: { id: 501, type: 'private' },
        from: { id: 501, first_name: 'P' },
        text: '/start',
      },
      deps,
    );
    await processCallback(
      {
        id: 'c',
        from: { id: 501, first_name: 'P' },
        message: { chat: { id: 501 }, message_id: 2 },
        data: 'gw:check:2908',
      },
      deps,
    );
    assert.ok(deleted.includes(KEYS.subsKey(501, -10011)));
  });
});

describe('E-01 getGiveaway', () => {
  test('details + checklist; owner tgId stripped', async () => {
    const gw = runningGw({
      ownerId: 9,
      drawState: { seed: 'secret' },
      owner: { tgId: 999, id: 9 },
      captchaOn: true,
    });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    const out = await handleGetGiveaway({ giveawayId: 2908 }, ctx(), deps);
    assert.equal(out.giveaway.ownerId, undefined);
    assert.equal(out.giveaway.drawState, undefined);
    assert.equal(JSON.stringify(out).includes('999'), false);
    assert.ok(Array.isArray(out.conditions));
    assert.ok(Array.isArray(out.tasks));
    assert.equal(out.tasks[0].taskKey.startsWith('sub_') || out.tasks[0].key === 'subscription', true);
    assert.equal(taskChecklist(out.conditions).length, out.conditions.length);
    assert.equal(publicGiveaway(gw).ownerId, undefined);
  });
});

describe('E-02 / E-03 / E-04 joinGiveaway', () => {
  test('happy path then ALREADY_JOINED; unique one row', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    const first = await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    assert.equal(first.joined, true);
    assert.equal(first.participantsCount, 1);
    assert.equal(deps.participants.length, 1);
    assert.equal(deps.ledger[0].reason, 'join');
    assert.equal(deps.ledger[0].amount, 1);
    assert.equal(deps.cacheStore.has(KEYS.lockJoinKey(2908, 1)), false);
    let code = null;
    try {
      await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    } catch (error) {
      code = error.code;
    }
    assert.equal(code, JOIN_CODES.ALREADY_JOINED);
    assert.equal(deps.participants.length, 1);
    assert.equal(deps.ledger.length, 1);
  });

  test('successful join messages the user that they are a participant', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    assert.equal(deps.sentMessages.length, 1);
    assert.equal(deps.sentMessages[0].chat_id, 501);
    assert.equal(deps.sentMessages[0].text, 'You are one of the participants in giveaway #2908.');
    try {
      await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    } catch {
      // second join is rejected; the notice stays a single send
    }
    assert.equal(deps.sentMessages.length, 1);
  });

  test('in-flight lock rejects a concurrent duplicate join', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    const userRow = await deps.upsertUser({ id: 501, first_name: 'P' });
    deps.cacheStore.set(KEYS.lockJoinKey(2908, userRow.id), 1);
    let err = null;
    try {
      await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    } catch (error) {
      err = error;
    }
    assert.equal(err && err.code, JOIN_CODES.ALREADY_JOINED);
    assert.equal(deps.participants.length, 0);
    assert.equal(deps.ledger.length, 0);
    assert.equal(deps.cacheStore.has(KEYS.lockJoinKey(2908, userRow.id)), true);
  });

  test('join lock is released when the join fails after claiming', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    deps.insertParticipant = async () => {
      throw new Error('insert failed');
    };
    await assert.rejects(() => handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps), /insert failed/);
    assert.equal(deps.cacheStore.has(KEYS.lockJoinKey(2908, 1)), false);
    assert.equal(deps.participants.length, 0);
    assert.equal(deps.ledger.length, 0);
  });

  test('verifying status is GIVEAWAY_ENDED', async () => {
    const gw = runningGw({ status: 'verifying', requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    let code = null;
    try {
      await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    } catch (error) {
      code = error.code;
    }
    assert.equal(code, JOIN_CODES.GIVEAWAY_ENDED);
    assert.equal(deps.participants.length, 0);
  });

  test('unmet subscription is NOT_ELIGIBLE with key', async () => {
    const gw = runningGw({ captchaOn: false, requiredChannels: [CH_A] });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    let err = null;
    try {
      await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    } catch (error) {
      err = error;
    }
    assert.equal(err.code, JOIN_CODES.NOT_ELIGIBLE);
    assert.equal(err.parameters.conditionKey, CONDITION_KEYS.SUBSCRIPTION);
    assert.equal(joinEligibility(gw, { conditions: [{ key: 'subscription', met: false, detail: 'no' }] }).code, JOIN_CODES.NOT_ELIGIBLE);
  });
});

describe('E-05 captcha lock', () => {
  test('missing/expired challenge fails closed (answer 0 cannot bypass)', () => {
    for (const expected of [null, undefined, '', 0]) {
      const result = evaluateCaptcha({ expected, answer: 0, attempts: 0, nowUnix: NOW });
      assert.equal(result.ok, false);
      assert.equal(result.met, false);
      assert.equal(result.attempts, 1);
    }
    assert.equal(
      evaluateCaptcha({ expected: 5, answer: '5', attempts: 0, nowUnix: NOW }).ok,
      true,
    );
    assert.equal(
      evaluateCaptcha({ expected: 5, answer: '', attempts: 0, nowUnix: NOW }).ok,
      false,
    );
  });

  test('challenge uses the injected fresh seed, not public ids', async () => {
    const gw = runningGw({ captchaOn: true, requiredChannels: [] });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    const seeds = [
      '00000000000000000000000000000001',
      '00000000000000000000000000000002',
    ];
    deps.secureSeed = () => seeds.shift();
    const first = await handleGetGiveaway({ giveawayId: 2908 }, ctx(), deps);
    const expectedFirst = newCaptchaChallenge('00000000000000000000000000000001');
    assert.equal(first.captcha.prompt, expectedFirst.prompt);
    const keys = captchaStoreKeys(2908, 1);
    assert.equal(await deps.kv.get(keys.question), expectedFirst.expected);
    const second = await handleGetGiveaway({ giveawayId: 2908 }, ctx(), deps);
    const expectedSecond = newCaptchaChallenge('00000000000000000000000000000002');
    assert.equal(second.captcha.prompt, expectedSecond.prompt);
    assert.notEqual(first.captcha.prompt, second.captcha.prompt);
    assert.notEqual(first.captcha.prompt, newCaptchaChallenge(2908 + 1).prompt);
  });

  test('verifyTask with a missing stored challenge does not pass on answer 0', async () => {
    const gw = runningGw({ captchaOn: true, requiredChannels: [] });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    const result = await handleVerifyTask(
      { giveawayId: 2908, taskKey: 'captcha', answer: 0 },
      ctx(),
      deps,
    );
    assert.equal(result.met, false);
    assert.equal(result.attempts, 1);
  });

  test('sixth attempt is CAPTCHA_LOCKED', async () => {
    let attempts = 0;
    let last;
    for (let i = 0; i < 5; i += 1) {
      last = evaluateCaptcha({ expected: 3, answer: 0, attempts, nowUnix: NOW });
      attempts = last.attempts;
      assert.equal(last.ok, false);
      assert.notEqual(last.code, JOIN_CODES.CAPTCHA_LOCKED);
    }
    const sixth = evaluateCaptcha({ expected: 3, answer: 0, attempts, nowUnix: NOW });
    assert.equal(sixth.code, JOIN_CODES.CAPTCHA_LOCKED);
    assert.equal(sixth.lockedUntil, NOW + LIMITS.CAPTCHA_COOLDOWN_SEC);

    const gw = runningGw({ captchaOn: true, requiredChannels: [] });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    await handleGetGiveaway({ giveawayId: 2908 }, ctx(), deps);
    for (let i = 0; i < 5; i += 1) {
      const r = await handleVerifyTask({ giveawayId: 2908, taskKey: 'captcha', answer: 0 }, ctx(), deps);
      assert.equal(r.met, false);
    }
    let code = null;
    try {
      await handleVerifyTask({ giveawayId: 2908, taskKey: 'captcha', answer: 0 }, ctx(), deps);
    } catch (error) {
      code = error.code;
    }
    assert.equal(code, JOIN_CODES.CAPTCHA_LOCKED);
  });
});

describe('E-06 verifyTask subscription', () => {
  test('getChatMember then memo; second call stays done', async () => {
    const gw = runningGw({ captchaOn: false, requiredChannels: [CH_A] });
    const deps = memoryJoinDeps({
      giveaways: [gw],
      chatMembers: { '501:-10011': { status: 'member' } },
    });
    const first = await handleVerifyTask({ giveawayId: 2908, taskKey: 'sub_11' }, ctx(), deps);
    assert.equal(first.met, true);
    assert.ok(deps.getChatMemberCalls.length >= 1);
    assert.equal(deps.cacheStore.has(KEYS.subsKey(501, -10011)), true);
    const second = await handleVerifyTask({ giveawayId: 2908, taskKey: 'sub_11' }, ctx(), deps);
    assert.equal(second.met, true);
    assert.equal(second.idempotent, true);
  });

  test('bot not admin is unverifiable and skips getChatMember', async () => {
    const channel = { ...CH_A, isBotAdmin: false };
    const gw = runningGw({ captchaOn: false, requiredChannels: [channel] });
    const deps = memoryJoinDeps({
      giveaways: [gw],
      chatMembers: { '501:-10011': { status: 'member' } },
    });
    const out = await handleGetGiveaway({ giveawayId: 2908 }, ctx(), deps);
    const sub = out.conditions.find((row) => row.key === CONDITION_KEYS.SUBSCRIPTION);
    assert.equal(sub.met, false);
    assert.equal(sub.unverifiable, true);
    assert.equal(deps.getChatMemberCalls.length, 0);
  });
});

describe('E-07 claimDailyToken', () => {
  test('non-participant is rejected with NOT_ELIGIBLE', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    await assert.rejects(
      () => handleClaimDailyToken({ giveawayId: 2908 }, ctx(), deps),
      (err) => err && err.code === JOIN_CODES.NOT_ELIGIBLE,
    );
    assert.equal(deps.ledger.length, 0);
  });

  test('first +1; repeat no-op; next local day +1', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    const before = deps.ledger.length;
    const first = await handleClaimDailyToken({ giveawayId: 2908 }, ctx(), deps);
    assert.equal(first.applied, true);
    assert.equal(deps.ledger.length, before + 1);
    assert.equal(deps.ledger[before].reason, 'daily');
    const again = await handleClaimDailyToken({ giveawayId: 2908 }, ctx(), deps);
    assert.equal(again.applied, false);
    assert.equal(deps.ledger.length, before + 1);
    const nextDay = NOW + 48 * 3600;
    deps.now = () => nextDay;
    const later = await handleClaimDailyToken({ giveawayId: 2908 }, ctx(), deps);
    assert.equal(later.applied, true);
    assert.equal(deps.ledger.length, before + 2);
    assert.notEqual(localCalendarDate(NOW, 0), localCalendarDate(nextDay, 0));
  });

  test('same device cannot join twice with a different Telegram account', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    const first = await handleJoinGiveaway({ giveawayId: 2908, deviceId: 'device-aaa' }, ctx(), deps);
    assert.equal(first.joined, true);
    let code = null;
    try {
      await handleJoinGiveaway(
        { giveawayId: 2908, deviceId: 'device-aaa' },
        { initData: { user: { id: 777, first_name: 'Q', language_code: 'en' } } },
        deps,
      );
    } catch (error) {
      code = error.code;
    }
    assert.equal(code, JOIN_CODES.DUPLICATE_ENTRY);
    assert.equal(deps.participants.length, 1);
    assert.equal(gw.fakeEntriesCount, 1);
  });

  test('participantsCount recovers if kv counter reset to 1 while db count > 0', async () => {
    const gw = runningGw({ requiredChannels: [], captchaOn: false, participantsCount: 42 });
    const deps = memoryJoinDeps({ giveaways: [gw] });
    const out = await handleJoinGiveaway({ giveawayId: 2908 }, ctx(), deps);
    assert.equal(out.participantsCount, 43);
    assert.equal(gw.participantsCount, 43);
  });

  test('private required channel omits broken t.me/c/<id> subscribe URL', () => {
    const screen = renderConditionsScreen(
      { lang: 'en', tgId: 1 },
      {
        appId: 9201387978,
        giveaway: { id: 1, status: 'running', channel: { id: 1, title: 'Priv', tgChatId: -100123 } },
        conditions: [
          {
            key: CONDITION_KEYS.SUBSCRIPTION,
            met: false,
            channel: { id: 2, title: 'PrivateReq', tgChatId: -100456 },
          },
        ],
      },
    );
    const urls = collect(screen.replyMarkup).filter((s) => s.startsWith('https://t.me/c/'));
    assert.deepEqual(urls, []);
  });
});
