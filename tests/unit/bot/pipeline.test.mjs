import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { isUniqueConstraintError, processCallback, processMessage } from '../../../tgcloud/lib/bot/pipeline.js';
import { t } from '../../../tgcloud/lib/i18n/t.js';
import { KEYS } from '../../../tgcloud/lib/config.js';

function memoryDeps(extra = {}) {
  const users = new Map();
  let nextId = 1;
  const referrals = [];
  const ledger = [];
  const cacheStore = new Map();
  const kvStore = new Map();
  const sent = [];
  const answers = [];

  return {
    stage: 'staging',
    now: () => 1_800_000_000,
    botUsername: 'staging_giveaway_bot',
    appId: 9201387978,
    cache: {
      async get(key) {
        return cacheStore.has(key) ? cacheStore.get(key) : null;
      },
      async set(key, value) {
        cacheStore.set(key, value);
      },
    },
    kv: {
      async add(key, value) {
        if (kvStore.has(key)) return false;
        kvStore.set(key, value ?? 1);
        return true;
      },
      async incr(key, n) {
        const next = (kvStore.get(key) || 0) + n;
        kvStore.set(key, next);
        return next;
      },
    },
    tokenLedger: {
      async insert(row) {
        ledger.push(row);
      },
    },
    send: {
      async send(chatId, screen) {
        sent.push({ op: 'send', chatId, screen });
        return { ok: true };
      },
      async edit(chatId, messageId, screen) {
        sent.push({ op: 'edit', chatId, messageId, screen });
        return { ok: true };
      },
    },
    async answerCb(params) {
      answers.push(params);
    },
    async floodCmd() {
      return { blocked: false, allowed: true };
    },
    async floodCb() {
      return { blocked: false, allowed: true };
    },
    async claimReferral(tgId) {
      const key = KEYS.reftKey(tgId);
      if (kvStore.has(key)) return false;
      kvStore.set(key, 1);
      return true;
    },
    async upsertUser(from, opts) {
      const existing = [...users.values()].find((u) => u.tgId === from.id);
      if (existing) {
        existing.lastSeen = opts.nowUnix;
        existing.isPremium = Boolean(from.is_premium);
        if (opts.onStart) existing.started = true;
        return existing;
      }
      const row = {
        id: nextId++,
        tgId: from.id,
        lang: from.language_code === 'fa' || from.language_code === 'ru' ? from.language_code : 'en',
        started: Boolean(opts.onStart),
        referredBy: opts.referredBy ?? null,
        referralCode: extra.codes && extra.codes[from.id] ? extra.codes[from.id] : null,
        starsBalance: 0,
        isPremium: Boolean(from.is_premium),
      };
      users.set(row.id, row);
      return row;
    },
    async saveReferralCode(userId, code) {
      users.get(userId).referralCode = code;
    },
    async saveUserLang(tgId, lang) {
      const row = [...users.values()].find((u) => u.tgId === tgId);
      if (row) row.lang = lang;
    },
    async findUserByReferralCode(code) {
      return [...users.values()].find((u) => u.referralCode === code) ?? null;
    },
    async insertReferral(ids) {
      if (referrals.some((r) => r.invitedId === ids.invitedId)) {
        return { inserted: false, reason: 'duplicate' };
      }
      referrals.push(ids);
      return { inserted: true };
    },
    async countReferrals(referrerId) {
      return referrals.filter((r) => r.referrerId === referrerId).length;
    },
    async countGiveaways() {
      return 0;
    },
    async countWins() {
      return 0;
    },
    async countParticipants() {
      return 0;
    },
    users,
    referrals,
    ledger,
    sent,
    answers,
    kvStore,
    ...extra,
  };
}

function msg(over = {}) {
  return {
    message_id: 1,
    chat: { id: 901, type: 'private' },
    from: { id: 901, first_name: 'A', language_code: 'en' },
    text: '/start',
    ...over,
  };
}

describe('H-01 /start pipeline', () => {
  test('fresh /start upserts started user and returns 7-row main menu', async () => {
    const deps = memoryDeps();
    const result = await processMessage(msg(), deps);
    assert.equal(result.ok, true);
    assert.equal(result.screen, 'mainMenu');
    assert.equal(result.replyMarkup.inline_keyboard.length, 7);
    assert.equal(result.blocks[0].type, 'photo');
    const user = [...deps.users.values()][0];
    assert.equal(user.started, true);
    assert.equal(user.tgId, 901);
    assert.equal(typeof user.referralCode, 'string');
    assert.equal(user.referralCode.length, 6);
    assert.equal(deps.sent[0].op, 'send');
  });
});

describe('H-03 referral attribution', () => {
  test('ref_ attributes once; second run no extra ledger row', async () => {
    const deps = memoryDeps({ codes: { 100: 'aaaaaa' } });
    await processMessage(
      msg({
        from: { id: 100, first_name: 'A', language_code: 'en' },
        chat: { id: 100, type: 'private' },
      }),
      deps,
    );
    const alice = [...deps.users.values()].find((u) => u.tgId === 100);
    alice.referralCode = 'aaaaaa';

    const first = await processMessage(
      msg({
        from: { id: 200, first_name: 'B', language_code: 'en' },
        chat: { id: 200, type: 'private' },
        text: '/start ref_aaaaaa',
      }),
      deps,
    );
    assert.equal(first.ok, true);
    const bob = [...deps.users.values()].find((u) => u.tgId === 200);
    assert.equal(bob.referredBy, alice.id);
    assert.equal(deps.referrals.length, 1);
    assert.equal(deps.ledger.length, 1);
    assert.equal(deps.ledger[0].amount, 1);
    assert.equal(deps.kvStore.get(KEYS.tokbalKey(alice.id)), 1);

    await processMessage(
      msg({
        from: { id: 200, first_name: 'B', language_code: 'en' },
        chat: { id: 200, type: 'private' },
        text: '/start ref_aaaaaa',
      }),
      deps,
    );
    assert.equal(deps.referrals.length, 1);
    assert.equal(deps.ledger.length, 1);
  });
});

describe('callbacks always answered', () => {
  test('menu:giveaways edits hub; lang:set:ru re-renders in ru including Main menu', async () => {
    const deps = memoryDeps();
    await processMessage(msg(), deps);
    const cb = {
      id: 'cb1',
      from: { id: 901, first_name: 'A', language_code: 'en' },
      message: { chat: { id: 901 }, message_id: 9 },
      data: 'menu:giveaways',
    };
    const hub = await processCallback(cb, deps);
    assert.equal(hub.screen, 'giveawaysHub');
    assert.equal(deps.answers.length, 1);

    const lang = await processCallback({ ...cb, id: 'cb2', data: 'lang:set:ru' }, deps);
    assert.equal(lang.screen, 'language');
    assert.equal(lang.meta.lang, 'ru');
    const menuLabel = lang.replyMarkup.inline_keyboard[1][0].text;
    assert.equal(menuLabel, t('ru', 'lang.mainMenu'));
    assert.match(JSON.stringify(lang.blocks), /Язык/);
  });

  test('Giveaways still opens when the menu photo cannot be edited in place', async () => {
    const deps = memoryDeps();
    deps.send.edit = async () => ({
      ok: false,
      action: 'fresh',
      error: { code: 400, description: 'Bad Request: there is no text in the message to edit' },
    });
    await processMessage(msg(), deps);
    const before = deps.sent.length;
    const hub = await processCallback(
      {
        id: 'cb-gw',
        from: { id: 901, first_name: 'A', language_code: 'en' },
        message: { chat: { id: 901 }, message_id: 9 },
        data: 'menu:giveaways',
      },
      deps,
    );
    assert.equal(hub.screen, 'giveawaysHub');
    assert.equal(hub.screen !== 'error', true);
    assert.equal(deps.sent.slice(before).some((row) => row.op === 'send'), true);
  });

  test('unknown callback is a no-op but still answered', async () => {
    const deps = memoryDeps();
    const result = await processCallback(
      {
        id: 'x',
        from: { id: 1, first_name: 'A' },
        message: { chat: { id: 1 }, message_id: 1 },
        data: 'nope:bad',
      },
      deps,
    );
    assert.equal(result.noop, true);
    assert.equal(deps.answers.length, 1);
  });

  test('Create a game callback is coming soon', async () => {
    const deps = memoryDeps();
    await processMessage(msg(), deps);
    const result = await processCallback(
      {
        id: 'g',
        from: { id: 901, first_name: 'A' },
        message: { chat: { id: 901 }, message_id: 1 },
        data: 'menu:game',
      },
      deps,
    );
    assert.equal(result.screen, 'comingSoon');
    assert.match(JSON.stringify(result.blocks), /Coming soon/);
  });
});

describe('flood + /q harness', () => {
  test('flood trips before register', async () => {
    const deps = memoryDeps({
      async floodCmd() {
        return { blocked: true, allowed: false };
      },
    });
    const result = await processMessage(msg(), deps);
    assert.equal(result.reason, 'flood');
    assert.equal(deps.users.size, 0);
  });

  test('staging /q send /help returns commands screen', async () => {
    const deps = memoryDeps();
    const result = await processMessage(
      msg({ text: `/q ${JSON.stringify({ action: 'send', text: '/help' })}` }),
      deps,
    );
    assert.equal(result.screen, 'commands');
  });

  test('production stage rejects /q', async () => {
    const deps = memoryDeps({ stage: 'production' });
    const result = await processMessage(
      msg({ text: `/q ${JSON.stringify({ action: 'send', text: '/start' })}` }),
      deps,
    );
    assert.equal(result.reason, 'harness_disabled');
  });
});

describe('pipeline diagnostics and chat routing', () => {
  test('unexpected edit errors are not treated as a fresh send', async () => {
    const deps = memoryDeps();
    deps.send.edit = async () => {
      throw { code: 500, description: 'Internal Server Error' };
    };
    await processMessage(msg(), deps);
    const before = deps.sent.length;
    const result = await processCallback(
      {
        id: 'cb-500',
        from: { id: 901, first_name: 'A', language_code: 'en' },
        message: { chat: { id: 901 }, message_id: 9 },
        data: 'menu:giveaways',
      },
      deps,
    );
    assert.equal(result.screen, 'error');
    assert.equal(deps.kvStore.get(KEYS.errKey('pipeline')), 1);
    assert.equal(deps.sent.slice(before).some((row) => row.op === 'send'), true);
  });

  test('SQLite unique errors retry referral code assignment', async () => {
    assert.equal(isUniqueConstraintError({ message: 'UNIQUE constraint failed: users.referral_code' }), true);
    assert.equal(isUniqueConstraintError({ code: 'SQLITE_CONSTRAINT' }), true);
    assert.equal(isUniqueConstraintError({ code: 500, message: 'disk I/O error' }), false);
    const deps = memoryDeps();
    let attempts = 0;
    deps.saveReferralCode = async (userId, code) => {
      attempts += 1;
      if (attempts === 1) {
        throw { message: 'UNIQUE constraint failed: users.referral_code' };
      }
      const user = [...deps.users.values()].find((row) => row.id === userId);
      if (user) user.referralCode = code;
    };
    await processMessage(msg(), deps);
    assert.equal(attempts, 2);
    const user = [...deps.users.values()][0];
    assert.equal(typeof user.referralCode, 'string');
  });

  test('group chats stay out of the private command pipeline', async () => {
    const deps = memoryDeps();
    const result = await processMessage(
      msg({
        chat: { id: -1001, type: 'supergroup' },
        text: '/admin',
      }),
      deps,
    );
    assert.equal(result.ignored, true);
    assert.equal(deps.users.size, 0);
  });
});
