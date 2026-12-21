// L1 suite for wallet ledger + tokens + stars stubs (session S1; spec §8.8,
// §18.2; QA §3 wallet row). Pure Node: no SDK imports (T-BOUND).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { KEYS, TTL } from '../../../tgcloud/lib/config.js';
import {
  APPEND_ONLY,
  LEDGER_REASONS,
  appendLedger,
  planLedgerInsert,
  reconciliationPredicate,
  sumLedger,
} from '../../../tgcloud/lib/wallet/ledger.js';
import {
  applyGrant,
  dailyClaimKey,
  grantDailyToken,
  grantJoinToken,
  grantReferralBonus,
  isDailyClaimAllowed,
  referralBonusAmount,
  spendToken,
} from '../../../tgcloud/lib/wallet/tokens.js';
import {
  NOT_IMPLEMENTED,
  addAuditEntry,
  deposit,
  getBalance,
  spend,
} from '../../../tgcloud/lib/wallet/stars.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('source purity + append-only', () => {
  test('wallet modules never import sdk', () => {
    for (const rel of [
      'tgcloud/lib/wallet/ledger.js',
      'tgcloud/lib/wallet/tokens.js',
      'tgcloud/lib/wallet/stars.js',
    ]) {
      const source = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      assert.doesNotMatch(source, /from\s+['"]sdk/);
    }
  });

  test('ledger.js has insert-only shapes (no update/delete code paths)', () => {
    const source = fs.readFileSync(path.join(REPO_ROOT, 'tgcloud/lib/wallet/ledger.js'), 'utf8');
    assert.equal(APPEND_ONLY, true);
    assert.doesNotMatch(source, /\.update\s*\(/);
    assert.doesNotMatch(source, /\.delete\s*\(/);
    assert.match(source, /insert/);
  });
});

describe('per-friend token math (QA §3 wallet row)', () => {
  test('counts 1–4 → +1; 5th → +3; 10th → +6 (not cumulative misread)', () => {
    const expected = {
      1: 1,
      2: 1,
      3: 1,
      4: 1,
      5: 3,
      6: 3,
      7: 3,
      8: 3,
      9: 3,
      10: 6,
      11: 6,
    };
    for (const [count, amount] of Object.entries(expected)) {
      assert.equal(referralBonusAmount(Number(count)), amount, `count ${count}`);
    }
    // Explicit 10th-friend case: 1+5=6, not 1+2+5 stacked as 8, not "only +5".
    assert.equal(referralBonusAmount(10), 6);
    assert.notEqual(referralBonusAmount(10), 5);
    assert.notEqual(referralBonusAmount(10), 8);
    assert.equal(referralBonusAmount(0), 0);
  });

  test('grantReferralBonus plans a referral ledger row of that amount', () => {
    const fifth = grantReferralBonus({ referrerId: 3, count: 5, invitedId: 9 });
    assert.equal(fifth.amount, 3);
    assert.equal(fifth.ledger.insert.amount, 3);
    assert.equal(fifth.ledger.insert.reason, 'referral');
    assert.equal(fifth.ledger.insert.userId, 3);
    const tenth = grantReferralBonus({ referrerId: 3, count: 10 });
    assert.equal(tenth.amount, 6);
  });
});

describe('daily-token calendar-day predicate (D12)', () => {
  test('missing claim is allowed; existing claim is not (same local day)', () => {
    assert.equal(isDailyClaimAllowed(null), true);
    assert.equal(isDailyClaimAllowed(undefined), true);
    assert.equal(isDailyClaimAllowed(1), false);
  });

  test('key is daily:<gid>:<uid>:<YYYY-MM-DD> with 48h TTL', () => {
    const now = Date.UTC(2026, 0, 2, 1, 0) / 1000; // 01:00 UTC 2 Jan
    const iran = 210; // local still 2 Jan 04:30
    const grant = grantDailyToken({
      userId: 8,
      giveawayId: 4,
      nowUnix: now,
      tzOffsetMin: iran,
      existingClaim: null,
    });
    assert.equal(grant.allowed, true);
    assert.equal(grant.localDate, '2026-01-02');
    assert.equal(grant.key, KEYS.dailyKey(4, 8, '2026-01-02'));
    assert.equal(grant.key, dailyClaimKey(4, 8, '2026-01-02'));
    assert.equal(grant.ttl, TTL.dailyKey);
    assert.equal(TTL.dailyKey, 172800);
    assert.equal(grant.ledger.insert.reason, 'daily');
    assert.equal(grant.ledger.insert.amount, 1);

    const denied = grantDailyToken({
      userId: 8,
      giveawayId: 4,
      nowUnix: now,
      tzOffsetMin: iran,
      existingClaim: 1,
    });
    assert.equal(denied.allowed, false);
    assert.equal(denied.ledger, null);
  });

  test('next local calendar day is a new claim (not a rolling 24h window)', () => {
    // Claim at local 23:00, return 30 min into the next local day.
    const tz = 0;
    const first = Date.UTC(2026, 5, 1, 23, 0) / 1000;
    const next = Date.UTC(2026, 5, 2, 23, 30) / 1000;
    const a = grantDailyToken({
      userId: 1,
      giveawayId: 2,
      nowUnix: first,
      tzOffsetMin: tz,
      existingClaim: null,
    });
    const b = grantDailyToken({
      userId: 1,
      giveawayId: 2,
      nowUnix: next,
      tzOffsetMin: tz,
      existingClaim: null,
    });
    assert.equal(a.localDate, '2026-06-01');
    assert.equal(b.localDate, '2026-06-02');
    assert.notEqual(a.key, b.key);
  });
});

describe('ledger shapes + reconciliation', () => {
  test('join grant is +1 with reason join', () => {
    const plan = grantJoinToken({ userId: 1, giveawayId: 9 });
    assert.deepEqual(plan.insert, {
      userId: 1,
      giveawayId: 9,
      reason: 'join',
      amount: 1,
    });
  });

  test('known reasons only; sum + drift predicate', async () => {
    assert.ok(LEDGER_REASONS.includes('join'));
    assert.equal(sumLedger([{ amount: 1 }, { amount: 3 }, { amount: 6 }]), 10);
    assert.deepEqual(reconciliationPredicate(10, 10), { reconciled: true, drift: 0 });
    assert.deepEqual(reconciliationPredicate(11, 10), { reconciled: false, drift: 1 });
    const inserted = [];
    await appendLedger({ insert: async (row) => inserted.push(row) }, {
      userId: 1,
      amount: 1,
      reason: 'join',
      giveawayId: 2,
    });
    assert.equal(inserted.length, 1);
    assert.throws(() => planLedgerInsert({ userId: 1, amount: 1, reason: 'nope' }), RangeError);
  });

  test('applyGrant claims first then increments tokbal', async () => {
    const kv = {
      keys: new Set(),
      counters: new Map(),
      async add(key) {
        if (this.keys.has(key)) return false;
        this.keys.add(key);
        return true;
      },
      async incr(key, n) {
        const next = (this.counters.get(key) || 0) + n;
        this.counters.set(key, next);
        return next;
      },
    };
    const ledger = { rows: [], async insert(row) { this.rows.push(row); } };
    const grant = grantJoinToken({ userId: 4, giveawayId: 1 });
    const first = await applyGrant({ kv, tokenLedger: ledger }, { ledger: grant, userId: 4 });
    assert.equal(first.applied, true);
    assert.equal(kv.counters.get(KEYS.tokbalKey(4)), 1);

    const daily = grantDailyToken({
      userId: 4,
      giveawayId: 1,
      nowUnix: 1_800_000_000,
      tzOffsetMin: 0,
      existingClaim: null,
    });
    const claimed = await applyGrant(
      { kv, tokenLedger: ledger },
      { ledger: daily.ledger, userId: 4, claimKey: daily.key, claimTtl: daily.ttl },
    );
    assert.equal(claimed.applied, true);
    const again = await applyGrant(
      { kv, tokenLedger: ledger },
      { ledger: daily.ledger, userId: 4, claimKey: daily.key, claimTtl: daily.ttl },
    );
    assert.equal(again.applied, false);
    assert.equal(again.reason, 'already_claimed');
  });
});

describe('stars §18.2 interface', () => {
  test('getBalance + addAuditEntry work; spend/deposit throw NOT_IMPLEMENTED', () => {
    assert.equal(getBalance({ starsBalance: 12 }), 12);
    assert.equal(getBalance(null), 0);
    const audit = addAuditEntry({ userId: 1, amount: -5, reason: 'game_fee' });
    assert.equal(audit.kind, 'stars_audit');
    assert.equal(audit.amount, -5);
    for (const fn of [spend, deposit, spendToken]) {
      assert.throws(
        () => fn(),
        (err) => err && err.code === NOT_IMPLEMENTED && err.message === NOT_IMPLEMENTED,
      );
    }
  });
});
