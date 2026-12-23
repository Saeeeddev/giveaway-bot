// L1 suite for checkConditions (session S1; spec §8.10, D6/D13; QA §3 entry
// row). Pure Node: no SDK imports (T-BOUND).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CONDITION_KEYS,
  CONDITION_ORDER,
  advisoryFingerprint,
  allConditionsMet,
  checkConditions,
  shouldBlockByFingerprint,
} from '../../../tgcloud/lib/giveaways/entry.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function giveaway(over = {}) {
  return {
    captchaOn: true,
    premiumOnly: true,
    minAccountLevel: 2,
    channelBoosts: 3,
    countries: ['IR', 'US'],
    friendsOnlyOn: true,
    requiredChannels: [
      { id: 11, title: 'Alpha' },
      { id: 22, title: 'Beta' },
    ],
    ...over,
  };
}

function user(over = {}) {
  return {
    id: 5,
    isPremium: false,
    accountLevel: 0,
    referredBy: null,
    ...over,
  };
}

function keysOf(rows) {
  return rows.map((r) => r.key);
}

describe('source purity', () => {
  test('entry.js never imports sdk', () => {
    const source = fs.readFileSync(path.join(REPO_ROOT, 'tgcloud/lib/giveaways/entry.js'), 'utf8');
    assert.doesNotMatch(source, /from\s+['"]sdk/);
  });
});

describe('checkConditions order + details', () => {
  test('order is subscriptions, captcha, premium, level, boosts, countries, one-device, friends-only', async () => {
    const rows = await checkConditions(giveaway(), user(), {
      membership: async () => ({ met: false }),
      captcha: async () => ({ met: false }),
      boosts: async () => ({ count: 0 }),
      countryHint: async () => null,
    });
    const compact = [];
    for (const row of rows) {
      if (compact[compact.length - 1] !== row.key) compact.push(row.key);
    }
    assert.deepEqual(compact, [...CONDITION_ORDER]);
    assert.equal(rows.filter((r) => r.key === CONDITION_KEYS.SUBSCRIPTION).length, 2);
  });

  test('account level detail string is exact QA fixture', async () => {
    const rows = await checkConditions(giveaway({ captchaOn: false, premiumOnly: false, channelBoosts: 0, countries: [], friendsOnlyOn: false, requiredChannels: [] }), user());
    const level = rows.find((r) => r.key === CONDITION_KEYS.ACCOUNT_LEVEL);
    assert.equal(level.detail, 'Account level at least 2: yours is 0');
    assert.equal(level.met, false);
    const met = await checkConditions(
      giveaway({
        captchaOn: false,
        premiumOnly: false,
        channelBoosts: 0,
        countries: [],
        friendsOnlyOn: false,
        requiredChannels: [],
      }),
      user({ accountLevel: 2 }),
    );
    assert.equal(met.find((r) => r.key === CONDITION_KEYS.ACCOUNT_LEVEL).met, true);
  });

  test('premium / boosts / captcha / friends-only boundaries', async () => {
    const unmet = await checkConditions(giveaway({ countries: [], minAccountLevel: 0, requiredChannels: [] }), user(), {
      captcha: async () => ({ met: false }),
      boosts: async () => ({ count: 2 }),
    });
    assert.equal(unmet.find((r) => r.key === CONDITION_KEYS.PREMIUM).met, false);
    assert.equal(unmet.find((r) => r.key === CONDITION_KEYS.CHANNEL_BOOSTS).met, false);
    assert.equal(unmet.find((r) => r.key === CONDITION_KEYS.CAPTCHA).met, false);
    assert.equal(unmet.find((r) => r.key === CONDITION_KEYS.FRIENDS_ONLY).met, false);

    const met = await checkConditions(
      giveaway({ countries: [], minAccountLevel: 0, requiredChannels: [] }),
      user({ isPremium: true, referredBy: 99, tasks: { captcha: 'done' } }),
      {
        captcha: async () => ({ met: true }),
        boosts: async () => ({ count: 3 }),
      },
    );
    assert.equal(met.find((r) => r.key === CONDITION_KEYS.PREMIUM).met, true);
    assert.equal(met.find((r) => r.key === CONDITION_KEYS.CHANNEL_BOOSTS).met, true);
    assert.equal(met.find((r) => r.key === CONDITION_KEYS.CAPTCHA).met, true);
    assert.equal(met.find((r) => r.key === CONDITION_KEYS.FRIENDS_ONLY).met, true);
  });

  test('countries heuristic: undeterminable + non-empty allowlist → blocked', async () => {
    const blocked = await checkConditions(
      giveaway({
        captchaOn: false,
        premiumOnly: false,
        minAccountLevel: 0,
        channelBoosts: 0,
        friendsOnlyOn: false,
        requiredChannels: [],
      }),
      user(),
      { countryHint: async () => null },
    );
    const row = blocked.find((r) => r.key === CONDITION_KEYS.COUNTRIES);
    assert.equal(row.met, false);
    assert.match(row.detail, /could not be determined/i);

    const allowed = await checkConditions(
      giveaway({
        captchaOn: false,
        premiumOnly: false,
        minAccountLevel: 0,
        channelBoosts: 0,
        friendsOnlyOn: false,
        requiredChannels: [],
      }),
      user(),
      { countryHint: async () => 'ir' },
    );
    assert.equal(allowed.find((r) => r.key === CONDITION_KEYS.COUNTRIES).met, true);
  });

  test('one-device is informational: met true in EVERY fixture; never false', async () => {
    const fixtures = [
      [giveaway(), user()],
      [giveaway({ requiredChannels: [], captchaOn: false, premiumOnly: false, minAccountLevel: 0, channelBoosts: 0, countries: [], friendsOnlyOn: false }), user({ isPremium: true, referredBy: 1, accountLevel: 9 })],
      [giveaway({ friendsOnlyOn: false }), user({ isPremium: true })],
    ];
    for (const [gw, u] of fixtures) {
      const rows = await checkConditions(gw, u, {
        membership: async () => ({ met: true }),
        captcha: async () => ({ met: true }),
        boosts: async () => ({ count: 99 }),
        countryHint: async () => 'US',
      });
      const device = rows.filter((r) => r.key === CONDITION_KEYS.ONE_DEVICE);
      assert.equal(device.length, 1);
      assert.equal(device[0].met, true);
      assert.notEqual(device[0].met, false);
    }
  });

  test('subscription rows use injected membership; unverifiable is not met', async () => {
    const rows = await checkConditions(giveaway({ captchaOn: false, premiumOnly: false, minAccountLevel: 0, channelBoosts: 0, countries: [], friendsOnlyOn: false }), user(), {
      membership: async (channel) =>
        channel.id === 11 ? { met: true } : { met: false, unverifiable: true },
    });
    const subs = rows.filter((r) => r.key === CONDITION_KEYS.SUBSCRIPTION);
    assert.equal(subs[0].met, true);
    assert.equal(subs[1].met, false);
    assert.equal(subs[1].unverifiable, true);
  });

  test('raw giveaway rows resolve required channels through checks', async () => {
    const raw = giveaway();
    delete raw.requiredChannels;
    const seen = [];
    const rows = await checkConditions(raw, user(), {
      requiredChannels: async () => [{ id: 11, title: 'Alpha' }],
      membership: async (channel) => {
        seen.push(channel.id);
        return { met: false, unverifiable: true };
      },
    });
    const subs = rows.filter((r) => r.key === CONDITION_KEYS.SUBSCRIPTION);
    assert.equal(subs.length, 1);
    assert.equal(subs[0].channelId, 11);
    assert.equal(subs[0].unverifiable, true);
    assert.deepEqual(seen, [11]);
  });

  test('condition details are localized through t(lang, key)', async () => {
    const faRows = await checkConditions(giveaway(), user({ lang: 'fa' }), {
      membership: async () => ({ met: false, unverifiable: true }),
      captcha: async () => ({ met: false }),
      boosts: async () => ({ count: 1 }),
      countryHint: async () => null,
    });
    const faText = /[\u0600-\u06FF]/;
    for (const row of faRows) {
      assert.equal(typeof row.detail, 'string');
      assert.equal(faText.test(row.detail), true, `fa.${row.key}: ${row.detail}`);
    }
    const ruRows = await checkConditions(
      giveaway({
        captchaOn: false,
        premiumOnly: false,
        minAccountLevel: 0,
        channelBoosts: 0,
        countries: [],
        friendsOnlyOn: false,
        requiredChannels: [],
      }),
      user({ lang: 'ru' }),
    );
    const ruText = /[\u0400-\u04FF]/;
    for (const row of ruRows) {
      assert.equal(ruText.test(row.detail), true, `ru.${row.key}: ${row.detail}`);
    }
  });
});

describe('advisory fingerprint never blocks (D13)', () => {
  test('records a hash but shouldBlockByFingerprint is always false', () => {
    const a = advisoryFingerprint({ platform: 'ios', tgwVersion: '7.0', userId: 1 });
    const b = advisoryFingerprint({ platform: 'ios', tgwVersion: '7.0', userId: 2 });
    assert.equal(a.fp, b.fp);
    assert.equal(a.block, false);
    assert.equal(shouldBlockByFingerprint(), false);
    assert.equal(shouldBlockByFingerprint(a), false);
  });
});

describe('allConditionsMet', () => {
  test('false until every gate including friends-only is met; one-device does not fail it', async () => {
    const rows = await checkConditions(
      giveaway({ requiredChannels: [], countries: [], channelBoosts: 0, minAccountLevel: 0 }),
      user({ isPremium: true, referredBy: 1 }),
      { captcha: async () => ({ met: true }) },
    );
    assert.equal(keysOf(rows).includes(CONDITION_KEYS.ONE_DEVICE), true);
    assert.equal(allConditionsMet(rows), true);
    const missing = await checkConditions(
      giveaway({ requiredChannels: [], countries: [], channelBoosts: 0, minAccountLevel: 0 }),
      user({ isPremium: true }),
      { captcha: async () => ({ met: true }) },
    );
    assert.equal(allConditionsMet(missing), false);
  });
});
