// L1 suite for users register / language / timezone (session S1; spec §5.1).
// Pure Node: no SDK imports (T-BOUND).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { KEYS } from '../../../tgcloud/lib/config.js';
import {
  insertReferral,
  planReferralInsert,
  planUserUpsert,
  upsertUser,
} from '../../../tgcloud/lib/users/register.js';
import {
  isSupportedLang,
  mapLanguageCode,
  resolveLang,
  resolveLangSources,
  setLang,
} from '../../../tgcloud/lib/users/language.js';
import {
  getTimezone,
  isValidTzOffsetMin,
  localCalendarDate,
  resolveTzSources,
  setTimezone,
} from '../../../tgcloud/lib/users/timezone.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NOW = 1_800_000_000;

function sourceOf(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
}

describe('source purity', () => {
  test('users modules import only relative lib files, never sdk', () => {
    for (const rel of [
      'tgcloud/lib/users/register.js',
      'tgcloud/lib/users/language.js',
      'tgcloud/lib/users/timezone.js',
    ]) {
      const source = sourceOf(rel);
      assert.doesNotMatch(source, /from\s+['"]sdk/);
      assert.doesNotMatch(source, /\brequire\s*\(/);
    }
  });
});

describe('planUserUpsert', () => {
  test('onConflictDoUpdate target is tgId; lastSeen + isPremium always', () => {
    const plan = planUserUpsert(
      { id: 901, is_premium: true, language_code: 'fa-IR' },
      { nowUnix: NOW, onStart: false },
    );
    assert.equal(plan.table, 'users');
    assert.equal(plan.conflictTarget, 'tgId');
    assert.equal(plan.insert.tgId, 901);
    assert.equal(plan.insert.lastSeen, NOW);
    assert.equal(plan.insert.isPremium, true);
    assert.equal(plan.insert.started, false);
    assert.equal(plan.insert.lang, 'fa');
    assert.equal(plan.insert.accountLevel, 0);
    assert.equal(plan.update.lastSeen, NOW);
    assert.equal(plan.update.isPremium, true);
    assert.equal(plan.update.started, undefined);
    assert.equal(plan.insert.referredBy, undefined);
  });

  test('started=true only on /start; referredBy insert-only', () => {
    const plan = planUserUpsert(
      { id: 7, language_code: 'ru' },
      { nowUnix: NOW, onStart: true, referredBy: 42 },
    );
    assert.equal(plan.insert.started, true);
    assert.equal(plan.update.started, true);
    assert.equal(plan.insert.referredBy, 42);
    assert.equal(plan.update.referredBy, undefined);
  });

  test('upsertUser calls insert + onConflictDoUpdate with the planned shapes', async () => {
    const calls = [];
    const usersTable = {
      insert(row) {
        calls.push(['insert', row]);
        return {
          onConflictDoUpdate(arg) {
            calls.push(['onConflictDoUpdate', arg]);
            return { ok: true };
          },
        };
      },
    };
    const from = { id: 1, is_premium: false, language_code: 'en' };
    const result = await upsertUser(usersTable, from, { nowUnix: NOW, onStart: true });
    assert.equal(result.ok, true);
    assert.equal(calls[0][0], 'insert');
    assert.equal(calls[1][0], 'onConflictDoUpdate');
    assert.equal(calls[1][1].target, 'tgId');
    assert.equal(calls[1][1].set.started, true);
  });
});

describe('referrals once-ever guard', () => {
  test('plan is uq_referral on invitedId', () => {
    const plan = planReferralInsert({ referrerId: 1, invitedId: 2 });
    assert.equal(plan.table, 'referrals');
    assert.equal(plan.unique, 'uq_referral');
    assert.deepEqual(plan.insert, { referrerId: 1, invitedId: 2 });
  });

  test('duplicate invitedId is absorbed', async () => {
    const table = {
      async insert() {
        const err = new Error('unique');
        err.code = 'uq_referral';
        throw err;
      },
    };
    const result = await insertReferral(table, { referrerId: 1, invitedId: 2 });
    assert.equal(result.inserted, false);
    assert.equal(result.reason, 'duplicate');
  });

  test('rejects self-referral', () => {
    assert.throws(() => planReferralInsert({ referrerId: 9, invitedId: 9 }), RangeError);
  });
});

describe('language priority chain', () => {
  test('mapLanguageCode: fa/en/ru, region tags, else en', () => {
    assert.equal(mapLanguageCode('fa'), 'fa');
    assert.equal(mapLanguageCode('en-US'), 'en');
    assert.equal(mapLanguageCode('ru_RU'), 'ru');
    assert.equal(mapLanguageCode('de'), 'en');
    assert.equal(mapLanguageCode(''), 'en');
    assert.equal(mapLanguageCode(null), 'en');
    assert.equal(isSupportedLang('fa'), true);
    assert.equal(isSupportedLang('de'), false);
  });

  test('cache → db → from.language_code → default en', () => {
    assert.deepEqual(resolveLangSources({ cacheGet: 'ru', dbLang: 'fa', languageCode: 'en' }), {
      lang: 'ru',
      source: 'cache',
    });
    assert.deepEqual(resolveLangSources({ cacheGet: null, dbLang: 'fa', languageCode: 'en' }), {
      lang: 'fa',
      source: 'db',
    });
    assert.deepEqual(resolveLangSources({ languageCode: 'fa-IR' }), {
      lang: 'fa',
      source: 'from',
    });
    assert.deepEqual(resolveLangSources({}), { lang: 'en', source: 'default' });
  });

  test('resolveLang hits cache first; setLang writes db then cache key', async () => {
    const cache = new Map();
    const cacheClient = {
      get: async (key) => (cache.has(key) ? cache.get(key) : null),
      set: async (key, value) => {
        cache.set(key, value);
      },
    };
    const first = await resolveLang({
      cache: cacheClient,
      loadUser: async () => ({ lang: 'fa' }),
      from: { language_code: 'ru' },
      tgId: 55,
    });
    assert.deepEqual(first, { lang: 'fa', source: 'db' });

    let saved;
    await setLang({
      cache: cacheClient,
      saveUserLang: async (id, lang) => {
        saved = { id, lang };
      },
      tgId: 55,
      lang: 'en-GB',
    });
    assert.deepEqual(saved, { id: 55, lang: 'en' });
    assert.equal(cache.get(KEYS.langKey(55)), 'en');

    const cached = await resolveLang({
      cache: cacheClient,
      loadUser: async () => ({ lang: 'fa' }),
      tgId: 55,
    });
    assert.deepEqual(cached, { lang: 'en', source: 'cache' });
  });
});

describe('timezone round-trip', () => {
  test('valid offsets include Iran +210 and UTC-12 / UTC+14 bounds', () => {
    assert.equal(isValidTzOffsetMin(210), true);
    assert.equal(isValidTzOffsetMin(-720), true);
    assert.equal(isValidTzOffsetMin(840), true);
    assert.equal(isValidTzOffsetMin(-721), false);
    assert.equal(isValidTzOffsetMin(1.5), false);
  });

  test('kv mirror wins over db; setTimezone writes both', async () => {
    assert.deepEqual(resolveTzSources({ kvGet: 210, dbOffset: 0 }), {
      tzOffsetMin: 210,
      source: 'kv',
    });
    const kv = new Map();
    const client = {
      get: async (key) => (kv.has(key) ? kv.get(key) : null),
      set: async (key, value) => {
        kv.set(key, value);
      },
    };
    let db = null;
    await setTimezone({
      kv: client,
      saveUserTz: async (id, offset) => {
        db = { id, offset };
      },
      tgId: 9,
      tzOffsetMin: 210,
    });
    assert.deepEqual(db, { id: 9, offset: 210 });
    assert.equal(kv.get(KEYS.tzKey(9)), 210);
    const got = await getTimezone({
      kv: client,
      loadUser: async () => ({ tzOffsetMin: 0 }),
      tgId: 9,
    });
    assert.deepEqual(got, { tzOffsetMin: 210, source: 'kv' });
  });

  test('localCalendarDate uses stored offset (D12)', () => {
    // 2026-03-20 22:30 UTC + Iran 210 → local 2026-03-21 02:00
    const unix = Date.UTC(2026, 2, 20, 22, 30) / 1000;
    assert.equal(localCalendarDate(unix, 210), '2026-03-21');
    assert.equal(localCalendarDate(unix, 0), '2026-03-20');
  });
});
