// L1 suite for giveaway create/edit validation (session S1; spec §8.2;
// QA §3 validate row). Pure Node: no SDK imports (T-BOUND).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LIMITS } from '../../../tgcloud/lib/config.js';
import {
  EDITABLE_STATUSES,
  JOIN_BTN_STYLES,
  RESULTS_IN_CHANNEL,
  fallbackAtFrom,
  validateCreate,
  validateEdit,
} from '../../../tgcloud/lib/giveaways/validate.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CREATED = 1_700_000_000;

function baseCreate(over = {}) {
  return {
    requiredChannels: [1, 2],
    winnerCount: 3,
    joinBtnText: 'Join',
    joinBtnStyle: 'green',
    resultsInChannel: 'separate_post',
    endCondition: 'by_time',
    endAt: CREATED + 3600,
    scheduledAt: CREATED,
    createdAt: CREATED,
    ...over,
  };
}

function errFields(result) {
  return result.errors.map((e) => e.field);
}

describe('source purity', () => {
  test('validate.js never imports sdk', () => {
    const source = fs.readFileSync(
      path.join(REPO_ROOT, 'tgcloud/lib/giveaways/validate.js'),
      'utf8',
    );
    assert.doesNotMatch(source, /from\s+['"]sdk/);
  });
});

describe('create validation', () => {
  test('happy path by_time / by_count / every resultsInChannel enum', () => {
    assert.equal(validateCreate(baseCreate()).ok, true);
    const byCount = validateCreate(
      baseCreate({
        endCondition: 'by_count',
        targetCount: 100,
        fallbackAt: fallbackAtFrom(CREATED),
        endAt: undefined,
      }),
    );
    assert.equal(byCount.ok, true);
    for (const mode of RESULTS_IN_CHANNEL) {
      assert.equal(validateCreate(baseCreate({ resultsInChannel: mode })).ok, true, mode);
    }
    assert.deepEqual(RESULTS_IN_CHANNEL, [
      'separate_post',
      'reply_to_post',
      'edit_original',
    ]);
  });

  test('≤10 required channels; 11 rejected', () => {
    assert.equal(validateCreate(baseCreate({ requiredChannels: new Array(10).fill(1) })).ok, true);
    const tooMany = validateCreate(baseCreate({ requiredChannels: new Array(11).fill(1) }));
    assert.equal(tooMany.ok, false);
    assert.ok(errFields(tooMany).includes('requiredChannels'));
    assert.equal(LIMITS.MAX_REQUIRED_CHANNELS, 10);
  });

  test('winnerCount 1..1000 boundaries', () => {
    assert.equal(validateCreate(baseCreate({ winnerCount: 1 })).ok, true);
    assert.equal(validateCreate(baseCreate({ winnerCount: 1000 })).ok, true);
    assert.ok(errFields(validateCreate(baseCreate({ winnerCount: 0 }))).includes('winnerCount'));
    assert.ok(errFields(validateCreate(baseCreate({ winnerCount: 1001 }))).includes('winnerCount'));
    assert.ok(errFields(validateCreate(baseCreate({ winnerCount: 2.5 }))).includes('winnerCount'));
  });

  test('join button text non-empty, ≤40 graphemes; style enum', () => {
    assert.ok(errFields(validateCreate(baseCreate({ joinBtnText: '   ' }))).includes('joinBtnText'));
    assert.equal(validateCreate(baseCreate({ joinBtnText: 'x'.repeat(40) })).ok, true);
    assert.ok(
      errFields(validateCreate(baseCreate({ joinBtnText: 'x'.repeat(41) }))).includes('joinBtnText'),
    );
    for (const style of JOIN_BTN_STYLES) {
      assert.equal(validateCreate(baseCreate({ joinBtnStyle: style })).ok, true, style);
    }
    assert.ok(errFields(validateCreate(baseCreate({ joinBtnStyle: 'purple' }))).includes('joinBtnStyle'));
  });

  test('by_count requires targetCount > 0 and fallbackAt = created+6 months', () => {
    const expected = fallbackAtFrom(CREATED);
    assert.equal(expected > CREATED + 170 * 86400, true);
    assert.equal(expected < CREATED + 190 * 86400, true);
    const missingTarget = validateCreate(
      baseCreate({ endCondition: 'by_count', fallbackAt: expected, targetCount: 0 }),
    );
    assert.ok(errFields(missingTarget).includes('targetCount'));
    const wrongFallback = validateCreate(
      baseCreate({
        endCondition: 'by_count',
        targetCount: 10,
        fallbackAt: expected + 1,
      }),
    );
    assert.ok(errFields(wrongFallback).includes('fallbackAt'));
  });

  test('by_time requires endAt > scheduledAt / publish time', () => {
    const equal = validateCreate(baseCreate({ scheduledAt: 100, endAt: 100 }));
    assert.ok(errFields(equal).includes('endAt'));
    const afterPublish = validateCreate(
      baseCreate({ scheduledAt: undefined, publishedAt: 50, endAt: 51 }),
    );
    assert.equal(afterPublish.ok, true);
  });

  test('invalid resultsInChannel rejected', () => {
    const bad = validateCreate(baseCreate({ resultsInChannel: 'same_post' }));
    assert.ok(errFields(bad).includes('resultsInChannel'));
  });
});

describe('edit rules', () => {
  const current = {
    id: 12,
    version: 3,
    status: 'scheduled',
    friendsOnlyOn: false,
    requiredChannels: [1],
    winnerCount: 1,
    joinBtnText: 'Join',
    joinBtnStyle: 'default',
    resultsInChannel: 'separate_post',
    endCondition: 'by_time',
    endAt: CREATED + 7200,
    scheduledAt: CREATED + 60,
    createdAt: CREATED,
  };

  test('version bump required; WHERE version matches', () => {
    const ok = validateEdit(current, { version: 3, joinBtnText: 'Go' });
    assert.equal(ok.ok, true);
    assert.equal(ok.update.set.version, 4);
    assert.deepEqual(ok.update.where, { id: 12, version: 3 });
    const stale = validateEdit(current, { version: 2, joinBtnText: 'Go' });
    assert.ok(errFields(stale).includes('version'));
    assert.equal(stale.update, null);
  });

  test('no friendsOnly toggle while running; allowed while scheduled', () => {
    const running = { ...current, status: 'running' };
    const denied = validateEdit(running, { version: 3, friendsOnlyOn: true });
    assert.ok(errFields(denied).includes('friendsOnlyOn'));
    const same = validateEdit(running, { version: 3, friendsOnlyOn: false });
    assert.equal(same.ok, true);
    const scheduledToggle = validateEdit(current, { version: 3, friendsOnlyOn: true });
    assert.equal(scheduledToggle.ok, true);
  });

  test('scheduledAt only while scheduled; endAt while running', () => {
    const running = { ...current, status: 'running', publishedAt: CREATED };
    const locked = validateEdit(running, { version: 3, scheduledAt: CREATED + 999 });
    assert.ok(errFields(locked).includes('scheduledAt'));
    const endAt = validateEdit(running, { version: 3, endAt: CREATED + 10_000 });
    assert.equal(endAt.ok, true);
    const sched = validateEdit(current, { version: 3, scheduledAt: CREATED + 120 });
    assert.equal(sched.ok, true);
  });

  test('finished/cancelled not editable', () => {
    assert.ok(EDITABLE_STATUSES.includes('scheduled'));
    assert.ok(EDITABLE_STATUSES.includes('running'));
    const finished = validateEdit({ ...current, status: 'finished' }, { version: 3 });
    assert.ok(errFields(finished).includes('status'));
  });
});
