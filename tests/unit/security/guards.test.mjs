// L1 unit suite for tgcloud/lib/security/guards.js + guardsStore.js (task 1.6;
// spec §6.1, §9.1, §11.1/§11.2, §15.2, §16; QA §7.4). Pure Node: no SDK
// imports (T-BOUND).
//
// Covers: the full admin role matrix (super/operator/support/non-admin ×
// every QA §7.4 admin action), flood thresholds and validation, ownership
// denials, every idempotency key derivation, and the thin injected kv/cache
// adapter (guardStore.js).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { KEYS, TTL } from '../../../tgcloud/lib/config.js';
import {
  ADMIN_ACTIONS,
  ADMIN_ROLES,
  ADMIN_ROLE_MATRIX,
  DEFAULT_FLOOD_LIMIT,
  FLOOD_LIMITS,
  FLOOD_WINDOWS_SEC,
  IDEMPOTENCY_KEY_DERIVATIONS,
  adminGate,
  broadcastLockKey,
  broadcastUserClaimKey,
  dailyClaimKey,
  drawLockKey,
  floodCheck,
  joinLockKey,
  ownershipCheck,
  publishClaimKey,
  referralClaimKey,
  resultsClaimKey,
  sentClaimKey,
} from '../../../tgcloud/lib/security/guards.js';
import {
  claim,
  createGuardsStore,
  floodCb,
  floodCmd,
} from '../../../tgcloud/lib/security/guardsStore.js';

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
);

const QA_ACTIONS = [
  'broadcast.start',
  'broadcast.cancel',
  'giveaway.forceDraw',
  'giveaway.forceCancel',
  'user.block',
  'user.unblock',
  'admins.add',
  'admins.remove',
  'audit.read',
];

// §11.2 role matrix: super all; operator operational actions (broadcasts,
// cancel/fix giveaways, user block/unblock) + read, no admin management;
// support read-only; non-admin nothing.
const EXPECTED_MATRIX = {
  super: {
    'broadcast.start': true,
    'broadcast.cancel': true,
    'giveaway.forceDraw': true,
    'giveaway.forceCancel': true,
    'user.block': true,
    'user.unblock': true,
    'admins.add': true,
    'admins.remove': true,
    'audit.read': true,
  },
  operator: {
    'broadcast.start': true,
    'broadcast.cancel': true,
    'giveaway.forceDraw': true,
    'giveaway.forceCancel': true,
    'user.block': true,
    'user.unblock': true,
    'admins.add': false,
    'admins.remove': false,
    'audit.read': true,
  },
  support: {
    'broadcast.start': false,
    'broadcast.cancel': false,
    'giveaway.forceDraw': false,
    'giveaway.forceCancel': false,
    'user.block': false,
    'user.unblock': false,
    'admins.add': false,
    'admins.remove': false,
    'audit.read': true,
  },
  'non-admin': {
    'broadcast.start': false,
    'broadcast.cancel': false,
    'giveaway.forceDraw': false,
    'giveaway.forceCancel': false,
    'user.block': false,
    'user.unblock': false,
    'admins.add': false,
    'admins.remove': false,
    'audit.read': false,
  },
};

describe('security guards modules purity', () => {
  test('guards.js imports only ../config.js; guardsStore.js imports only config + guards', () => {
    const guardsSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'tgcloud/lib/security/guards.js'),
      'utf8',
    );
    const guardsSpecifiers = [
      ...guardsSrc.matchAll(/from\s+['"]([^'"]+)['"]/g),
    ].map((match) => match[1]);
    assert.deepEqual(guardsSpecifiers, ['../config.js']);
    assert.doesNotMatch(guardsSrc, /\brequire\s*\(/);
    assert.doesNotMatch(guardsSrc, /\bimport\s*\(/);
    assert.doesNotMatch(guardsSrc, /\bMath\.random\b/);
    assert.doesNotMatch(guardsSrc, /\bsetTimeout\b|\bsetInterval\b/);

    const storeSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'tgcloud/lib/security/guardsStore.js'),
      'utf8',
    );
    const storeSpecifiers = [
      ...storeSrc.matchAll(/from\s+['"]([^'"]+)['"]/g),
    ].map((match) => match[1]);
    assert.deepEqual(storeSpecifiers, ['../config.js', './guards.js']);
    assert.doesNotMatch(storeSrc, /\brequire\s*\(/);
    assert.doesNotMatch(storeSrc, /\bimport\s*\(/);
    assert.doesNotMatch(storeSrc, /\bMath\.random\b/);
    assert.doesNotMatch(storeSrc, /\bsetTimeout\b|\bsetInterval\b/);
  });
});

describe('floodCheck thresholds and validation (spec §6.1, §5.4)', () => {
  test('constants match the spec windows and default limit', () => {
    assert.deepEqual(FLOOD_LIMITS, { cmd: 20, cb: 20 });
    assert.deepEqual(FLOOD_WINDOWS_SEC, { cmd: 60, cb: 10 });
    assert.equal(DEFAULT_FLOOD_LIMIT, 20);
    assert.equal(FLOOD_WINDOWS_SEC.cmd, TTL.floodCmdKey);
    assert.equal(FLOOD_WINDOWS_SEC.cb, TTL.floodCbKey);
    assert.equal(Object.isFrozen(FLOOD_LIMITS), true);
    assert.equal(Object.isFrozen(FLOOD_WINDOWS_SEC), true);
  });

  test('more than 20 taps in the window trips: 20 allowed, 21 blocked (cmd and cb)', () => {
    for (const limit of [FLOOD_LIMITS.cmd, FLOOD_LIMITS.cb]) {
      const atLimit = floodCheck(20, limit);
      assert.deepEqual(atLimit, {
        allowed: true,
        blocked: false,
        count: 20,
        limit: 20,
        remaining: 0,
      });
      const under = floodCheck(19, limit);
      assert.equal(under.allowed, true);
      assert.equal(under.blocked, false);
      assert.equal(under.remaining, 1);
      const over = floodCheck(21, limit);
      assert.deepEqual(over, {
        allowed: false,
        blocked: true,
        count: 21,
        limit: 20,
        remaining: 0,
      });
      assert.equal(floodCheck(0, limit).allowed, true);
      assert.equal(floodCheck(100, limit).blocked, true);
    }
  });

  test('object counters, explicit override and default limit', () => {
    assert.equal(floodCheck({ count: 5, limit: 5 }).allowed, true);
    assert.equal(floodCheck({ count: 6, limit: 5 }).blocked, true);
    assert.equal(floodCheck({ count: 21 }).allowed, false);
    assert.equal(floodCheck({ count: 20 }).allowed, true);
    // Explicit limit argument wins over the object's limit.
    const overridden = floodCheck({ count: 5, limit: 5 }, 10);
    assert.equal(overridden.allowed, true);
    assert.equal(overridden.limit, 10);
    assert.equal(overridden.remaining, 5);
    // Limit 0 allows zero and blocks the first tap.
    assert.equal(floodCheck(0, 0).allowed, true);
    assert.equal(floodCheck(1, 0).blocked, true);
    // Default limit applies to numeric counts without an explicit limit.
    assert.equal(floodCheck(20).allowed, true);
    assert.equal(floodCheck(21).blocked, true);
    // Explicit limit overrides even the default for numeric counts.
    assert.equal(floodCheck(3, 2).blocked, true);
  });

  test('rejects invalid counters and limits', () => {
    assert.throws(() => floodCheck(-1), TypeError);
    assert.throws(() => floodCheck(Number.NaN), TypeError);
    assert.throws(() => floodCheck(Number.POSITIVE_INFINITY), TypeError);
    assert.throws(() => floodCheck(null), TypeError);
    assert.throws(() => floodCheck(undefined), TypeError);
    assert.throws(() => floodCheck({}), TypeError);
    assert.throws(() => floodCheck({ count: '5' }), TypeError);
    assert.throws(() => floodCheck({ count: -2 }), TypeError);
    assert.throws(() => floodCheck(5, -1), RangeError);
    assert.throws(() => floodCheck(5, 1.5), RangeError);
    assert.throws(() => floodCheck(5, '20'), RangeError);
    assert.throws(() => floodCheck(5, Number.NaN), RangeError);
  });
});

describe('adminGate role matrix (spec §11.2; QA §7.4)', () => {
  test('exports exactly the QA §7.4 action and role sets', () => {
    assert.deepEqual([...ADMIN_ACTIONS], QA_ACTIONS);
    assert.deepEqual([...ADMIN_ROLES], [
      'super',
      'operator',
      'support',
      'non-admin',
    ]);
    assert.equal(Object.isFrozen(ADMIN_ACTIONS), true);
    assert.equal(Object.isFrozen(ADMIN_ROLES), true);
    assert.equal(Object.isFrozen(ADMIN_ROLE_MATRIX), true);
    for (const role of ADMIN_ROLES) {
      assert.equal(Object.isFrozen(ADMIN_ROLE_MATRIX[role]), true);
      assert.deepEqual(
        Object.keys(ADMIN_ROLE_MATRIX[role]).sort(),
        [...QA_ACTIONS].sort(),
      );
    }
  });

  test('full matrix: super/operator/support/non-admin × every admin action', () => {
    for (const role of Object.keys(EXPECTED_MATRIX)) {
      for (const action of QA_ACTIONS) {
        const expected = EXPECTED_MATRIX[role][action];
        assert.equal(
          adminGate(role, action),
          expected,
          `${role} × ${action} must be ${expected ? 'allowed' : 'denied'}`,
        );
        assert.equal(
          ADMIN_ROLE_MATRIX[role][action],
          expected,
          `exported matrix ${role} × ${action}`,
        );
      }
    }
  });

  test('support is read-only, operator has no admin management, non-admin nothing', () => {
    for (const action of QA_ACTIONS) {
      if (action !== 'audit.read') {
        assert.equal(adminGate('support', action), false, `support ${action}`);
      }
    }
    assert.equal(adminGate('support', 'audit.read'), true);
    assert.equal(adminGate('operator', 'admins.add'), false);
    assert.equal(adminGate('operator', 'admins.remove'), false);
    assert.equal(adminGate('operator', 'broadcast.start'), true);
    assert.equal(adminGate('operator', 'giveaway.forceDraw'), true);
    assert.equal(adminGate('operator', 'giveaway.forceCancel'), true);
    assert.equal(adminGate('operator', 'user.block'), true);
    assert.equal(adminGate('operator', 'user.unblock'), true);
    for (const action of QA_ACTIONS) {
      assert.equal(adminGate('non-admin', action), false, `non-admin ${action}`);
    }
    assert.equal(
      ADMIN_ACTIONS.every((action) => adminGate('super', action) === true),
      true,
    );
  });

  test('unknown roles, unknown actions, missing and prototype names fail closed', () => {
    assert.equal(adminGate('owner', 'audit.read'), false);
    assert.equal(adminGate('admin', 'audit.read'), false);
    assert.equal(adminGate('SUPER', 'audit.read'), false);
    assert.equal(adminGate('super', 'broadcast.delete'), false);
    assert.equal(adminGate('super', 'adm: broadcast'), false);
    assert.equal(adminGate('super', ''), false);
    assert.equal(adminGate('', 'audit.read'), false);
    assert.equal(adminGate(null, 'audit.read'), false);
    assert.equal(adminGate(undefined, 'audit.read'), false);
    assert.equal(adminGate('super', null), false);
    assert.equal(adminGate('super', undefined), false);
    assert.equal(adminGate(123, 'audit.read'), false);
    assert.equal(adminGate('super', 123), false);
    assert.equal(adminGate('__proto__', 'audit.read'), false);
    assert.equal(adminGate('constructor', 'audit.read'), false);
    assert.equal(adminGate('super', '__proto__'), false);
    assert.equal(adminGate('super', 'constructor'), false);
    assert.equal(adminGate('super', 'toString'), false);
  });
});

describe('ownershipCheck (spec §16)', () => {
  test('allows the owner and matches numeric/string representations', () => {
    assert.equal(ownershipCheck(42, 42), true);
    assert.equal(ownershipCheck('42', '42'), true);
    assert.equal(ownershipCheck(42, '42'), true);
    assert.equal(ownershipCheck('42', 42), true);
    assert.equal(ownershipCheck(' 42 ', 42), true);
    assert.equal(ownershipCheck(0, 0), true);
  });

  test('denies other users and invalid/missing ids', () => {
    assert.equal(ownershipCheck(100, 200), false);
    assert.equal(ownershipCheck('100', '200'), false);
    assert.equal(ownershipCheck('100', 200), false);
    assert.equal(ownershipCheck(42, null), false);
    assert.equal(ownershipCheck(null, 42), false);
    assert.equal(ownershipCheck(null, null), false);
    assert.equal(ownershipCheck(undefined, undefined), false);
    assert.equal(ownershipCheck('', ''), false);
    assert.equal(ownershipCheck('   ', 42), false);
    assert.equal(ownershipCheck(42, ''), false);
    assert.equal(ownershipCheck(Number.NaN, Number.NaN), false);
    assert.equal(ownershipCheck(Number.POSITIVE_INFINITY, Infinity), false);
    assert.equal(ownershipCheck({ id: 42 }, { id: 42 }), false);
    assert.equal(ownershipCheck(false, false), false);
  });
});

describe('idempotency key derivations (spec §5.4, §15.2)', () => {
  test('exact key shapes and numeric/string id equivalence', () => {
    assert.equal(sentClaimKey('publish', 42), 'sent:publish:42');
    assert.equal(sentClaimKey('publish', '42'), 'sent:publish:42');
    assert.equal(sentClaimKey('results', 'gw-9'), 'sent:results:gw-9');
    assert.equal(sentClaimKey('job', 0), 'sent:job:0');

    assert.equal(publishClaimKey(42), 'sent:publish:42');
    assert.equal(publishClaimKey('77'), 'sent:publish:77');
    assert.equal(resultsClaimKey(42), 'sent:results:42');
    assert.equal(resultsClaimKey('77'), 'sent:results:77');
    assert.equal(broadcastUserClaimKey(7, 9001), 'sent:broadcast:7:9001');
    assert.equal(
      broadcastUserClaimKey('7', '9001'),
      'sent:broadcast:7:9001',
    );

    assert.equal(drawLockKey(42), 'lock:draw:42');
    assert.equal(joinLockKey(42, 9001), 'lock:join:42:9001');
    assert.equal(broadcastLockKey('job-5'), 'lock:broadcast:job-5');

    assert.equal(dailyClaimKey(42, 9001, '2026-12-18'), 'daily:42:9001:2026-12-18');
    assert.equal(referralClaimKey(12345), 'reft:12345');
    assert.equal(referralClaimKey('12345'), 'reft:12345');
  });

  test('derivations use config key templates', () => {
    assert.equal(drawLockKey(42), KEYS.lockDrawKey(42));
    assert.equal(joinLockKey(42, 9001), KEYS.lockJoinKey(42, 9001));
    assert.equal(broadcastLockKey('job-5'), KEYS.lockBroadcastKey('job-5'));
    assert.equal(
      broadcastUserClaimKey(3, 4),
      KEYS.sentKey('broadcast:3', 4),
    );
    assert.equal(publishClaimKey(42), KEYS.sentKey('publish', 42));
    assert.equal(resultsClaimKey(42), KEYS.sentKey('results', 42));
    assert.equal(dailyClaimKey(1, 2, '2026-01-02'), KEYS.dailyKey(1, 2, '2026-01-02'));
    assert.equal(referralClaimKey(9), KEYS.reftKey(9));
  });

  test('frozen registry contains every derivation', () => {
    assert.equal(Object.isFrozen(IDEMPOTENCY_KEY_DERIVATIONS), true);
    assert.deepEqual(
      Object.keys(IDEMPOTENCY_KEY_DERIVATIONS).sort(),
      [
        'broadcastLockKey',
        'broadcastUserClaimKey',
        'dailyClaimKey',
        'drawLockKey',
        'joinLockKey',
        'publishClaimKey',
        'referralClaimKey',
        'resultsClaimKey',
        'sentClaimKey',
      ],
    );
    assert.equal(IDEMPOTENCY_KEY_DERIVATIONS.sentClaimKey, sentClaimKey);
    assert.equal(IDEMPOTENCY_KEY_DERIVATIONS.publishClaimKey, publishClaimKey);
    assert.equal(IDEMPOTENCY_KEY_DERIVATIONS.resultsClaimKey, resultsClaimKey);
    assert.equal(
      IDEMPOTENCY_KEY_DERIVATIONS.broadcastUserClaimKey,
      broadcastUserClaimKey,
    );
    assert.equal(IDEMPOTENCY_KEY_DERIVATIONS.drawLockKey, drawLockKey);
    assert.equal(IDEMPOTENCY_KEY_DERIVATIONS.joinLockKey, joinLockKey);
    assert.equal(
      IDEMPOTENCY_KEY_DERIVATIONS.broadcastLockKey,
      broadcastLockKey,
    );
    assert.equal(IDEMPOTENCY_KEY_DERIVATIONS.dailyClaimKey, dailyClaimKey);
    assert.equal(IDEMPOTENCY_KEY_DERIVATIONS.referralClaimKey, referralClaimKey);
  });

  test('rejects empty/non-finite ids and malformed local dates', () => {
    assert.throws(() => sentClaimKey('', 1), TypeError);
    assert.throws(() => sentClaimKey(null, 1), TypeError);
    assert.throws(() => sentClaimKey('job', ''), TypeError);
    assert.throws(() => sentClaimKey('job', Number.NaN), TypeError);
    assert.throws(() => sentClaimKey('job', Number.POSITIVE_INFINITY), TypeError);
    assert.throws(() => sentClaimKey('job', undefined), TypeError);
    assert.throws(() => sentClaimKey('job', {}), TypeError);
    assert.throws(() => publishClaimKey(''), TypeError);
    assert.throws(() => resultsClaimKey(null), TypeError);
    assert.throws(() => broadcastUserClaimKey(7, ''), TypeError);
    assert.throws(() => broadcastUserClaimKey(null, 7), TypeError);
    assert.throws(() => drawLockKey(''), TypeError);
    assert.throws(() => joinLockKey(1, null), TypeError);
    assert.throws(() => broadcastLockKey(''), TypeError);
    assert.throws(() => referralClaimKey(''), TypeError);

    for (const badDate of [
      '',
      '2026-1-01',
      '18-12-2026',
      '20261218',
      '2026-12-18T00:00:00Z',
      '2026-13-40x',
      null,
      undefined,
      20261218,
    ]) {
      assert.throws(
        () => dailyClaimKey(1, 2, badDate),
        TypeError,
        `date ${String(badDate)}`,
      );
    }
    assert.throws(() => dailyClaimKey('', 2, '2026-12-18'), TypeError);
    assert.throws(() => dailyClaimKey(1, '', '2026-12-18'), TypeError);
  });
});

describe('guardsStore thin kv/cache adapter (spec §5.4, §15.2)', () => {
  function makeRecorder() {
    const calls = [];
    return {
      calls,
      cache: {
        async incr(...args) {
          calls.push(['cache', 'incr', ...args]);
          return 1;
        },
        async add(...args) {
          calls.push(['cache', 'add', ...args]);
          return true;
        },
        async delete(...args) {
          calls.push(['cache', 'delete', ...args]);
          return true;
        },
      },
      kv: {
        async add(...args) {
          calls.push(['kv', 'add', ...args]);
          return true;
        },
      },
    };
  }

  test('validates injected clients and store surface', () => {
    assert.throws(() => createGuardsStore(), TypeError);
    assert.throws(() => createGuardsStore({}), TypeError);
    assert.throws(
      () => createGuardsStore({ cache: {}, kv: { add() {} } }),
      /cache client is missing/,
    );
    assert.throws(
      () => createGuardsStore({ cache: { incr() {}, add() {}, delete() {} } }),
      /kv client is required/,
    );
    assert.throws(
      () =>
        createGuardsStore({
          cache: { incr() {}, add() {}, delete() {} },
          kv: {},
        }),
      /kv client is missing add/,
    );
    assert.throws(
      () =>
        createGuardsStore({
          cache: { incr() {}, add() {} },
          kv: { add() {} },
        }),
      /cache client is missing delete/,
    );
    const { cache, kv } = makeRecorder();
    const store = createGuardsStore({ cache, kv });
    assert.equal(Object.isFrozen(store), true);
    assert.deepEqual(
      Object.keys(store).sort(),
      [
        'claimBroadcastUser',
        'claimDaily',
        'claimPublish',
        'claimReferral',
        'claimResults',
        'claimSent',
        'flood',
        'lockBroadcast',
        'lockDraw',
        'lockJoin',
        'releaseJoinLock',
      ],
    );
    assert.throws(() => store.flood('unknown', 1), RangeError);
  });

  test('floodCmd / floodCb use cache atomic incr with the §5.4 keys and TTLs', async () => {
    const cmdCalls = [];
    const cmdCache = {
      async incr(...args) {
        cmdCalls.push(args);
        return 20;
      },
    };
    const allowed = await floodCmd(cmdCache, 9001);
    assert.deepEqual(cmdCalls, [['flood:cmd:9001', 1, { ttl: 60 }]]);
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.blocked, false);
    assert.equal(allowed.key, 'flood:cmd:9001');
    assert.equal(allowed.kind, 'cmd');
    assert.equal(allowed.count, 20);
    assert.equal(allowed.limit, 20);

    const blocked = await floodCmd(
      { async incr() { return 21; } },
      9001,
    );
    assert.equal(blocked.blocked, true);
    assert.equal(blocked.remaining, 0);

    const cbCalls = [];
    const cbCache = {
      async incr(...args) {
        cbCalls.push(args);
        return 1;
      },
    };
    const cb = await floodCb(cbCache, 55);
    assert.deepEqual(cbCalls, [['flood:cb:55', 1, { ttl: 10 }]]);
    assert.equal(cb.allowed, true);
    assert.equal(cb.key, 'flood:cb:55');
    assert.equal(cb.kind, 'cb');
    await assert.rejects(() => floodCmd(null, 1), TypeError);
    await assert.rejects(() => floodCb({}, 1), TypeError);
  });

  test('store.flood routes cmd/cb and rejects unknown kinds', async () => {
    const { cache, kv, calls } = makeRecorder();
    const store = createGuardsStore({ cache, kv });
    const cmd = await store.flood('cmd', 77);
    assert.equal(cmd.kind, 'cmd');
    assert.equal(cmd.key, 'flood:cmd:77');
    const cb = await store.flood('cb', 77);
    assert.equal(cb.kind, 'cb');
    assert.equal(cb.key, 'flood:cb:77');
    assert.deepEqual(calls, [
      ['cache', 'incr', 'flood:cmd:77', 1, { ttl: 60 }],
      ['cache', 'incr', 'flood:cb:77', 1, { ttl: 10 }],
    ]);
    assert.throws(() => store.flood('other', 77), RangeError);
  });

  test('claim helper calls add with optional ttl and validates', async () => {
    const calls = [];
    const client = {
      async add(...args) {
        calls.push(args);
        return calls.length === 1;
      },
    };
    assert.equal(await claim(client, 'sent:x:1', 259200), true);
    assert.equal(await claim(client, 'reft:5', null), false);
    assert.equal(await claim(client, 'lock:draw:1'), false);
    assert.deepEqual(calls, [
      ['sent:x:1', 1, { ttl: 259200 }],
      ['reft:5', 1],
      ['lock:draw:1', 1],
    ]);
    await assert.rejects(() => claim(client, '', 10), TypeError);
    await assert.rejects(() => claim(null, 'k', 10), TypeError);
    await assert.rejects(() => claim({}, 'k', 10), TypeError);
  });

  test('all store claim/lock/release methods use the right store, key and TTL', async () => {
    const { cache, kv, calls } = makeRecorder();
    const store = createGuardsStore({ cache, kv });
    assert.equal(await store.claimSent('publish', 42), true);
    assert.equal(await store.claimPublish(42), true);
    assert.equal(await store.claimResults(42), true);
    assert.equal(await store.claimBroadcastUser(7, 9001), true);
    assert.equal(await store.lockDraw(42), true);
    assert.equal(await store.lockJoin(42, 9001), true);
    assert.equal(await store.lockBroadcast('job-5'), true);
    assert.equal(await store.claimDaily(42, 9001, '2026-12-18'), true);
    assert.equal(await store.claimReferral(12345), true);
    assert.equal(await store.releaseJoinLock(42, 9001), true);
    assert.deepEqual(calls, [
      ['kv', 'add', 'sent:publish:42', 1, { ttl: 259200 }],
      ['kv', 'add', 'sent:publish:42', 1, { ttl: 259200 }],
      ['kv', 'add', 'sent:results:42', 1, { ttl: 259200 }],
      ['kv', 'add', 'sent:broadcast:7:9001', 1, { ttl: 259200 }],
      ['cache', 'add', 'lock:draw:42', 1, { ttl: 300 }],
      ['cache', 'add', 'lock:join:42:9001', 1, { ttl: 30 }],
      ['kv', 'add', 'lock:broadcast:job-5', 1, { ttl: 21600 }],
      ['kv', 'add', 'daily:42:9001:2026-12-18', 1, { ttl: 172800 }],
      ['kv', 'add', 'reft:12345', 1],
      ['cache', 'delete', 'lock:join:42:9001'],
    ]);
  });

  test('claim/lock failures propagate false exactly once', async () => {
    const calls = [];
    const cache = {
      async incr() { return 1; },
      async add(...args) {
        calls.push(['cache', 'add', ...args]);
        return false;
      },
      async delete(...args) {
        calls.push(['cache', 'delete', ...args]);
        return false;
      },
    };
    const kv = {
      async add(...args) {
        calls.push(['kv', 'add', ...args]);
        return false;
      },
    };
    const store = createGuardsStore({ cache, kv });
    assert.equal(await store.claimPublish(9), false);
    assert.equal(await store.lockDraw(9), false);
    assert.equal(await store.claimReferral(9), false);
    assert.equal(await store.releaseJoinLock(9, 8), false);
    assert.equal(calls.length, 4);
  });
});
