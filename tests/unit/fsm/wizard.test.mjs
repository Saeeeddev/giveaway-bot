// L1 unit suite for tgcloud/lib/fsm/wizard.js + fsmStore.js (task 1.5;
// spec §6.3; QA §3 fsm row). Pure Node: no SDK imports (T-BOUND).
//
// Covers: step registry, every transition for wizard steps 1–7 + timezone
// sub-dialog + filters editor, Back pops with data intact, parse errors keep
// the step, new wizard replaces old with draft-exists confirmation, the 24 h
// expiry predicate, spill decision at ~50 KB, and the kv store adapter.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LIMITS, KEYS, TTL } from '../../../tgcloud/lib/config.js';
import {
  DRAFT_SPILL_BYTES,
  DEFAULT_INITIAL_STEP,
  FILTERS_STEP,
  KV_BUDGET,
  TIMEZONE_STEP,
  WIZARD_ALL_STEP_NAMES,
  WIZARD_EVENT_TYPES,
  WIZARD_STEP_NAMES,
  WIZARD_TTL_SEC,
  createInitialState,
  createWizardReducer,
  defineStep,
  getStep,
  hasStep,
  isExpired,
  kvBudget,
  kvByteLength,
  listSteps,
  reduce,
  registerStep,
  unregisterStep,
  wizardReducer,
} from '../../../tgcloud/lib/fsm/wizard.js';
import {
  createFsmStore,
  deleteState,
  getState,
  saveState,
} from '../../../tgcloud/lib/fsm/fsmStore.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NOW = 1_800_000_000;
const USER = Object.freeze({ tgId: 777, lang: 'en' });

function renderFor(name) {
  return (user, data, context = {}) => ({
    screen: name,
    user,
    data,
    errorKey: context.errorKey ?? null,
  });
}

function makeSteps() {
  return {
    step1: defineStep({
      render: renderFor('step1'),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.step1.error' };
        if (text === 'fail-next') return { errorKey: 'wiz.step1.error', next: 'step2' };
        if (text === 'fail-patch') {
          return { errorKey: 'wiz.step1.error', data: { attempts: 1 }, next: 'step2' };
        }
        if (text === 'skip') return { next: 'step3' };
        if (text === 'unknown') return { next: 'notRegistered' };
        if (text === 'stay') return { data: { s1: 'stay' } };
        if (text === 'noop') return null;
        return { data: { channel: text }, next: 'step2' };
      },
      onCallback(data, arg) {
        if (arg === 'cancel') return { cancel: true };
        if (arg === 'delete') return { deleteDraft: true };
        if (arg === 'stay') return { data: { s1: 'cbstay' } };
        if (arg === 'rootBackPatch') return { back: true, data: { s1: 'root-back' } };
        if (arg === 'rootBack') return { back: true };
        if (arg === 'noop') return null;
        return { data: { channel: arg }, next: 'step2' };
      },
    }),
    step2: defineStep({
      render: renderFor('step2'),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.step2.error' };
        if (text === 'noop') return null;
        if (text === 'stay') return { data: { subs: ['stay'] } };
        const subs = Array.isArray(data.subs) ? data.subs : [];
        return { data: { subs: [...subs, text] }, next: 'step3' };
      },
      onCallback(data, arg) {
        if (arg === 'cancel') return { cancel: true };
        if (arg === 'nextTrue') return { next: true };
        if (arg === 'back') return { back: true };
        if (arg === 'noop') return null;
        if (arg === 'emptyPatch') return { data: {}, next: 'step3' };
        return { next: 'step3', data: { s2arg: arg } };
      },
    }),
    step3: defineStep({
      render: renderFor('step3'),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.step3.error' };
        if (text === 'back') return { back: true, data: { post: 'backed' } };
        if (text === 'spill') {
          return { data: { blob: 'x'.repeat(DRAFT_SPILL_BYTES) }, next: 'step4' };
        }
        if (text === 'noop') return undefined;
        return { data: { post: text }, next: 'step4' };
      },
      onCallback(data, arg) {
        if (arg === 'back') return { back: true };
        if (arg === 'stay') return { data: { s3cb: true } };
        return null;
      },
    }),
    step4: defineStep({
      render: renderFor('step4'),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.step4.error' };
        if (text === 'fail-patch') {
          return { errorKey: 'wiz.step4.error', data: { winnersAttempt: 2 }, next: 'step5' };
        }
        return { data: { winners: Number(text) }, next: 'step5' };
      },
      onCallback(data, arg) {
        if (arg === 'back') return { back: true };
        if (arg === 'stay') return { data: { winners: 5 } };
        if (arg === 'invalid') return { next: 'step3' };
        return { data: { winners: Number(arg) }, next: 'step5' };
      },
    }),
    step5: defineStep({
      render: renderFor('step5'),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.step5.error' };
        if (text === 'back') return { back: true };
        if (text === 'noop') return null;
        return { data: { scheduledAt: text }, next: 'step6' };
      },
      onCallback(data, arg) {
        if (arg === 'rightAway') return { next: 'step6', data: { rightAway: true } };
        if (arg === 'schedule') {
          if (data.tzOffsetMin === undefined || data.tzOffsetMin === null) {
            return { next: TIMEZONE_STEP, data: { wantSchedule: true } };
          }
          return { next: 'step6', data: { scheduledAt: 123 } };
        }
        if (arg === 'back') return { back: true };
        if (arg === 'cancel') return { cancel: true };
        if (arg === 'stay') return { data: { s5cb: true } };
        return null;
      },
    }),
    [TIMEZONE_STEP]: defineStep({
      render: renderFor(TIMEZONE_STEP),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.tz.error' };
        if (text === 'fail-next') return { errorKey: 'wiz.tz.error', next: 'step5' };
        if (text === 'cancel') return { cancel: true };
        return { back: true, data: { tzOffsetMin: 210 } };
      },
      onCallback(data, arg) {
        if (arg === 'back') return { back: true };
        if (arg === 'noop') return null;
        return { errorKey: 'wiz.tz.error' };
      },
    }),
    step6: defineStep({
      render: renderFor('step6'),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.step6.error' };
        if (text === 'back') return { back: true };
        return { data: { joinBtnText: text }, advance: 'step7' };
      },
      onCallback(data, arg) {
        if (arg === 'green') {
          return { next: 'step7', data: { joinBtnText: 'Claim', joinBtnStyle: 'green' } };
        }
        if (arg === 'blue') {
          return { next: 'step7', data: { joinBtnText: 'Join', joinBtnStyle: 'blue' } };
        }
        if (arg === 'stay') return { data: { joinBtnStyle: 'red' } };
        if (arg === 'back') return { back: true };
        if (arg === 'noop') return null;
        if (arg === 'invalid') return { next: 'step4' };
        if (arg === 'both') return { next: 'step7', advance: 'step4' };
        return { next: 'step7', data: { joinBtnStyle: arg } };
      },
    }),
    step7: defineStep({
      render: renderFor('step7'),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.step7.error' };
        if (text === 'back') return { back: true };
        return { data: { endAt: text } };
      },
      onCallback(data, arg) {
        if (arg === 'count') return { data: { endCondition: 'by_count' } };
        if (arg === 'time') return { next: TIMEZONE_STEP, data: { endCondition: 'by_time' } };
        if (arg === 'filters') return { next: FILTERS_STEP, data: { filtersOpen: true } };
        if (arg === 'bad') return { errorKey: 'wiz.step7.error', next: FILTERS_STEP };
        if (arg === 'bad-patch') {
          return { errorKey: 'wiz.step7.error', data: { badAttempt: true }, next: FILTERS_STEP };
        }
        if (arg === 'skipMain') return { next: 'step1' };
        if (arg === 'noNextTrue') return { next: true };
        if (arg === 'unknown') return { next: 'missingStep' };
        if (arg === 'badNextValue') return { next: 42 };
        if (arg === 'badData') return { data: 'not-an-object' };
        if (arg === 'badErrorKey') return { errorKey: '' };
        if (arg === 'nonObject') return 'nope';
        if (arg === 'back') return { back: true };
        if (arg === 'noop') return null;
        if (arg === 'cancel') return { cancel: true };
        if (arg === 'delete') return { deleteDraft: true };
        return { data: { s7cb: arg } };
      },
    }),
    [FILTERS_STEP]: defineStep({
      render: renderFor(FILTERS_STEP),
      onText(data, text) {
        if (text === 'fail') return { errorKey: 'wiz.filters.error' };
        return { data: { filterNote: text } };
      },
      onCallback(data, arg) {
        if (arg === 'toggle') return { data: { premiumOnly: !data.premiumOnly } };
        if (arg === 'done') return { back: true, data: { filtersDone: true } };
        if (arg === 'back') return { back: true };
        if (arg === 'fail') return { errorKey: 'wiz.filters.error' };
        if (arg === 'noop') return null;
        if (arg === 'cancel') return { cancel: true };
        return null;
      },
    }),
  };
}

function makeReducer(options = {}) {
  return createWizardReducer({ steps: makeSteps(), now: () => NOW, ...options });
}

function startState(reducer = makeReducer(), data = {}) {
  return reducer(null, { type: 'start', user: USER, now: NOW, data }).stateOut;
}

function expectSingleRender(result, stepName, errorKey = null) {
  const renders = result.actions.filter((action) => action.type === 'render');
  assert.equal(renders.length, 1);
  assert.equal(renders[0].step, stepName);
  assert.equal(renders[0].errorKey, errorKey);
  assert.equal(renders[0].screen.screen, stepName);
  assert.equal(renders[0].screen.errorKey, errorKey);
  return renders[0];
}

function payloadOfBytes(targetBytes) {
  const wrapper = '{"p":""}';
  const padding = targetBytes - wrapper.length;
  assert.ok(padding >= 0);
  const value = { p: 'x'.repeat(padding) };
  assert.equal(kvByteLength(value), targetBytes);
  return value;
}

// ---------------------------------------------------------------------------
// Module contract and pure helpers
// ---------------------------------------------------------------------------

describe('wizard module contract', () => {
  test('exports canonical step names, TTL and spill threshold from config', () => {
    assert.deepEqual(WIZARD_STEP_NAMES, [
      'step1',
      'step2',
      'step3',
      'step4',
      'step5',
      'step6',
      'step7',
    ]);
    assert.equal(DEFAULT_INITIAL_STEP, 'step1');
    assert.equal(TIMEZONE_STEP, 'timezone');
    assert.equal(FILTERS_STEP, 'filters');
    assert.deepEqual(WIZARD_ALL_STEP_NAMES, [
      ...WIZARD_STEP_NAMES,
      'timezone',
      'filters',
    ]);
    assert.equal(WIZARD_TTL_SEC, LIMITS.FSM_TTL_HOURS * 60 * 60);
    assert.equal(WIZARD_TTL_SEC, 24 * 60 * 60);
    assert.equal(DRAFT_SPILL_BYTES, LIMITS.DRAFT_SPILL_BYTES);
    assert.equal(DRAFT_SPILL_BYTES, 50 * 1024);
    assert.ok(DRAFT_SPILL_BYTES < 64 * 1024, 'spill threshold must leave kv margin (L8)');
    assert.deepEqual({ ...KV_BUDGET }, { KV: 'kv', SPILL: 'spill' });
    assert.equal(WIZARD_EVENT_TYPES.START, 'start');
    assert.equal(WIZARD_EVENT_TYPES.CONFIRM_REPLACE, 'confirmReplace');
    assert.equal(WIZARD_EVENT_TYPES.CANCEL_REPLACE, 'cancelReplace');
    assert.equal(WIZARD_EVENT_TYPES.TEXT, 'text');
    assert.equal(WIZARD_EVENT_TYPES.CALLBACK, 'callback');
    assert.equal(WIZARD_EVENT_TYPES.BACK, 'back');
    assert.equal(WIZARD_EVENT_TYPES.CANCEL, 'cancel');
    assert.equal(WIZARD_EVENT_TYPES.DELETE_DRAFT, 'deleteDraft');
    assert.equal(wizardReducer, reduce);
  });

  test('source stays pure: only config.js relative import, no sdk/npm imports', () => {
    for (const rel of ['tgcloud/lib/fsm/wizard.js', 'tgcloud/lib/fsm/fsmStore.js']) {
      const source = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      const specifiers = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
      assert.deepEqual(specifiers, ['../config.js'], `${rel} imports`);
      assert.doesNotMatch(source, /\brequire\s*\(/);
      assert.doesNotMatch(source, /\bimport\s*\(/);
    }
  });

  test('kvByteLength measures UTF-8 bytes and rejects non-JSON values', () => {
    assert.equal(kvByteLength({}), 2);
    assert.equal(kvByteLength({ a: 'é' }), Buffer.byteLength(JSON.stringify({ a: 'é' }), 'utf8'));
    assert.equal(kvByteLength({ a: 'म' }), Buffer.byteLength(JSON.stringify({ a: 'म' }), 'utf8'));
    assert.equal(kvByteLength({ a: '🙂' }), Buffer.byteLength(JSON.stringify({ a: '🙂' }), 'utf8'));
    assert.equal(kvByteLength({ a: 'x' }), 9);
    assert.throws(() => kvByteLength(undefined), TypeError);
    assert.throws(() => kvByteLength(() => {}), TypeError);
    const cyclic = {};
    cyclic.self = cyclic;
    assert.throws(() => kvByteLength(cyclic), TypeError);
  });

  test('kvBudget boundary is exactly 50 KB (> spills, <= stays kv)', () => {
    assert.equal(kvBudget({}), 'kv');
    assert.equal(kvBudget(payloadOfBytes(DRAFT_SPILL_BYTES - 1)), 'kv');
    assert.equal(kvBudget(payloadOfBytes(DRAFT_SPILL_BYTES)), 'kv');
    assert.equal(kvBudget(payloadOfBytes(DRAFT_SPILL_BYTES + 1)), 'spill');
    assert.equal(kvBudget({ blob: 'x'.repeat(DRAFT_SPILL_BYTES) }), 'spill');
  });

  test('isExpired implements the 24 h predicate and boundary conditions', () => {
    const state = { step: 'step1', data: {}, history: [], updatedAt: NOW };
    assert.equal(isExpired(null, NOW), false);
    assert.equal(isExpired(undefined, NOW), false);
    assert.equal(isExpired({ step: 'step1', data: {} }, NOW), false);
    assert.equal(isExpired({ step: 'step1', data: {}, updatedAt: null }, NOW), false);
    assert.equal(isExpired(state, NOW), false);
    assert.equal(isExpired(state, NOW + WIZARD_TTL_SEC), false);
    assert.equal(isExpired(state, NOW + WIZARD_TTL_SEC + 1), true);
    assert.equal(isExpired(state, NOW - 10), false);
    assert.equal(isExpired(state, NOW + 10, 9), true);
    assert.equal(isExpired(state, NOW + 10, 10), false);
    assert.throws(() => isExpired(state, Number.NaN), TypeError);
    assert.throws(() => isExpired(state, NOW, 0), RangeError);
    assert.throws(() => isExpired(state, NOW, -1), RangeError);
    assert.throws(() => isExpired([], NOW), TypeError);
  });
});

// ---------------------------------------------------------------------------
// Step registry and state construction
// ---------------------------------------------------------------------------

describe('step registry', () => {
  test('defineStep validates handlers and freezes the definition', () => {
    const valid = {
      render() {},
      onText() {},
      onCallback() {},
      extra: 'kept',
    };
    const defined = defineStep(valid);
    assert.equal(defined.extra, 'kept');
    assert.ok(Object.isFrozen(defined));
    assert.equal('render' in defined, true);

    assert.throws(() => defineStep(null), TypeError);
    assert.throws(() => defineStep([]), TypeError);
    assert.throws(() => defineStep({ onText() {}, onCallback() {} }), TypeError);
    assert.throws(() => defineStep({ render() {}, onCallback() {} }), TypeError);
    assert.throws(() => defineStep({ render() {}, onText() {} }), TypeError);
    assert.throws(
      () => defineStep({ render: 1, onText() {}, onCallback() {} }),
      TypeError,
    );
  });

  test('register/get/has/list/unregister and duplicate/unknown handling', () => {
    const name = 'testStepAlpha';
    const definition = { render() {}, onText() {}, onCallback() {} };
    try {
      assert.equal(hasStep(name), false);
      assert.equal(hasStep(123), false);
      const registered = registerStep(name, definition);
      assert.ok(Object.isFrozen(registered));
      assert.equal(hasStep(name), true);
      assert.equal(getStep(name), registered);
      assert.ok(listSteps().includes(name));
      assert.throws(() => registerStep(name, definition), RangeError);
      assert.throws(() => getStep('noSuchStep'), RangeError);
      assert.throws(() => getStep(null), RangeError);
      assert.equal(unregisterStep(name), true);
      assert.equal(unregisterStep(name), false);
      assert.equal(unregisterStep(42), false);
      assert.equal(hasStep(name), false);
    } finally {
      unregisterStep(name);
    }
  });

  test('registerStep rejects malformed names', () => {
    const definition = { render() {}, onText() {}, onCallback() {} };
    for (const bad of ['', 'bad name', 'bad:name', '1step', 'a'.repeat(65), null, 7]) {
      assert.throws(() => registerStep(bad, definition), TypeError);
    }
    const tooLong = 'a'.repeat(64);
    try {
      assert.ok(registerStep(tooLong, definition));
    } finally {
      unregisterStep(tooLong);
    }
  });

  test('default reducer uses the module-level registered registry', () => {
    const name = 'testGlobalStep';
    const definition = {
      render(user, data, context) {
        return { screen: name, user, data, errorKey: context.errorKey };
      },
      onText(data, text) {
        return { data: { text }, next: 'testGlobalNext' };
      },
      onCallback() {
        return null;
      },
    };
    const nextName = 'testGlobalNext';
    try {
      registerStep(name, definition);
      const custom = createWizardReducer({ initialStep: name, now: NOW });
      const started = custom(null, { type: 'start', user: USER, now: NOW });
      assert.equal(started.stateOut.step, name);
      assert.equal(started.actions[1].screen.screen, name);

      registerStep(nextName, definition);
      const next = custom(started.stateOut, { type: 'text', text: 'hi', now: NOW });
      assert.equal(next.stateOut.step, nextName);
      assert.equal(next.stateOut.data.text, 'hi');

      assert.throws(() => reduce(null, { type: 'start', now: NOW }), RangeError);
      const globalState = { step: name, data: { seed: 1 }, history: [], updatedAt: NOW };
      const globalNext = reduce(globalState, { type: 'text', text: 'hey', now: NOW + 1 });
      assert.equal(globalNext.stateOut.step, nextName);
      assert.equal(globalNext.stateOut.data.text, 'hey');
      assert.equal(globalNext.stateOut.data.seed, 1);
    } finally {
      unregisterStep(name);
      unregisterStep(nextName);
    }
  });

  test('createInitialState normalizes defaults and validates fields', () => {
    const fresh = createInitialState();
    assert.deepEqual(fresh, { step: 'step1', data: {}, history: [], updatedAt: null });
    const inputData = { a: 1 };
    const inputHistory = ['step1'];
    const custom = createInitialState({
      step: 'step3',
      data: inputData,
      history: inputHistory,
      updatedAt: NOW,
    });
    assert.deepEqual(custom, {
      step: 'step3',
      data: { a: 1 },
      history: ['step1'],
      updatedAt: NOW,
    });
    custom.data.a = 2;
    assert.equal(inputData.a, 1);
    custom.history.push('step2');
    assert.deepEqual(inputHistory, ['step1']);

    assert.throws(() => createInitialState(null), TypeError);
    assert.throws(() => createInitialState({ step: '' }), TypeError);
    assert.throws(() => createInitialState({ data: [] }), TypeError);
    assert.throws(() => createInitialState({ history: 'step1' }), TypeError);
    assert.throws(() => createInitialState({ history: [''] }), TypeError);
    assert.throws(() => createInitialState({ updatedAt: 'now' }), TypeError);
    assert.throws(() => createInitialState({ updatedAt: Number.POSITIVE_INFINITY }), TypeError);
  });
});

// ---------------------------------------------------------------------------
// Start / replace / cancel / expiry semantics
// ---------------------------------------------------------------------------

describe('start, draft confirmation and replacement', () => {
  test('start creates a fresh 24 h state and renders step 1', () => {
    const reducer = makeReducer();
    const result = reducer(null, { type: 'start', user: USER, now: NOW });
    assert.deepEqual(result.stateOut, {
      step: 'step1',
      data: {},
      history: [],
      updatedAt: NOW,
    });
    assert.equal(result.actions.length, 2);
    assert.deepEqual(result.actions[0], {
      type: 'saveState',
      state: result.stateOut,
      storage: 'kv',
    });
    const render = result.actions[1];
    assert.equal(render.type, 'render');
    assert.equal(render.step, 'step1');
    assert.equal(render.errorKey, null);
    assert.equal(render.data, result.stateOut.data);
    assert.equal(render.screen.user, USER);
    assert.equal(render.screen.screen, 'step1');
  });

  test('start accepts initial data and a constant injected clock', () => {
    const reducer = createWizardReducer({ steps: makeSteps(), now: 1_700_000_000 });
    const result = reducer(null, {
      type: 'start',
      user: USER,
      data: { seed: true },
    });
    assert.equal(result.stateOut.updatedAt, 1_700_000_000);
    assert.deepEqual(result.stateOut.data, { seed: true });
    assert.throws(
      () => reducer(null, { type: 'start', data: [] }),
      TypeError,
    );
  });

  test('start with an existing active wizard emits confirmReplace without replacing', () => {
    const reducer = makeReducer();
    const old = startState(reducer, { channel: 'keep-me' });
    old.step = 'step3';
    old.history = ['step1', 'step2'];
    const result = reducer(old, { type: 'start', user: USER, now: NOW + 5 });
    assert.deepEqual(result.stateOut, old);
    assert.deepEqual(result.actions, [
      {
        type: 'confirmReplace',
        existingStep: 'step3',
        existingData: { channel: 'keep-me' },
      },
    ]);

    const canceled = reducer(old, { type: 'cancelReplace', user: USER, now: NOW + 6 });
    assert.deepEqual(canceled.stateOut, old);
    expectSingleRender(canceled, 'step3');
    assert.equal(canceled.actions[0].screen.data.channel, 'keep-me');

    const replaced = reducer(old, { type: 'confirmReplace', user: USER, now: NOW + 7 });
    assert.deepEqual(replaced.stateOut, {
      step: 'step1',
      data: {},
      history: [],
      updatedAt: NOW + 7,
    });
    assert.deepEqual(
      replaced.actions.map((action) => action.type),
      ['deleteState', 'saveState', 'render'],
    );
    assert.equal(replaced.actions[0].reason, 'replaced');
    assert.equal(replaced.actions[2].screen.user, USER);
  });

  test('start confirmed replaces directly and expired drafts replace without confirmation', () => {
    const reducer = makeReducer();
    const old = startState(reducer, { channel: 'old' });
    const confirmed = reducer(old, {
      type: 'start',
      confirmed: true,
      user: USER,
      now: NOW + 1,
    });
    assert.equal(confirmed.stateOut.data.channel, undefined);
    assert.equal(confirmed.actions[0].reason, 'replaced');

    const expired = { ...old, updatedAt: NOW - WIZARD_TTL_SEC - 1 };
    const result = reducer(expired, { type: 'start', user: USER, now: NOW });
    assert.equal(result.stateOut.step, 'step1');
    assert.deepEqual(result.stateOut.data, {});
    assert.equal(result.actions[0].type, 'deleteState');
    assert.equal(result.actions[0].reason, 'expired');
    assert.equal(result.actions[1].type, 'saveState');
    assert.equal(result.actions[2].type, 'render');
  });

  test('confirmReplace with no state starts fresh; cancelReplace with no state does nothing', () => {
    const reducer = makeReducer();
    const confirmed = reducer(null, { type: 'confirmReplace', user: USER, now: NOW });
    assert.equal(confirmed.stateOut.step, 'step1');
    assert.equal(confirmed.actions[0].type, 'saveState');
    assert.equal(confirmed.actions[1].type, 'render');

    const canceled = reducer(null, { type: 'cancelReplace', now: NOW });
    assert.deepEqual(canceled, { stateOut: null, actions: [] });

    const expired = { step: 'step2', data: {}, history: [], updatedAt: NOW - WIZARD_TTL_SEC - 1 };
    const expiredCancel = reducer(expired, { type: 'cancelReplace', now: NOW });
    assert.deepEqual(expiredCancel, {
      stateOut: null,
      actions: [{ type: 'deleteState', reason: 'expired' }],
    });
  });

  test('factory validates options and supports Map steps and custom transitions', () => {
    assert.throws(() => createWizardReducer(null), TypeError);
    assert.throws(() => createWizardReducer({ initialStep: '' }), TypeError);
    assert.throws(() => createWizardReducer({ ttlSec: 0 }), RangeError);
    assert.throws(() => createWizardReducer({ ttlSec: -5 }), RangeError);
    assert.throws(() => createWizardReducer({ ttlSec: '600' }), TypeError);
    assert.throws(() => createWizardReducer({ steps: [] }), TypeError);
    assert.throws(() => createWizardReducer({ steps: { bad: { render() {} } } }), TypeError);
    assert.throws(() => createWizardReducer({ steps: { bad: null } }), TypeError);
    assert.throws(() => createWizardReducer({ transitions: 5 }), TypeError);
    assert.throws(
      () => createWizardReducer({ transitions: { step1: 5 } }),
      TypeError,
    );
    assert.throws(
      () => createWizardReducer({ transitions: { 'bad name': 'step2' } }),
      TypeError,
    );
    assert.throws(
      () => createWizardReducer({ transitions: { step1: 'bad name' } }),
      TypeError,
    );

    const map = new Map(Object.entries(makeSteps()));
    const mapReducer = createWizardReducer({
      steps: map,
      initialStep: 'step4',
      transitions: { step4: 'step5' },
    });
    const started = mapReducer(null, { type: 'start', now: NOW });
    assert.equal(started.stateOut.step, 'step4');
    const next = mapReducer(started.stateOut, { type: 'callback', arg: '7', now: NOW });
    assert.equal(next.stateOut.step, 'step5');

    const fnReducer = createWizardReducer({
      steps: makeSteps(),
      transitions: (from, to) => from === 'step1' && to === 'step7',
    });
    assert.throws(
      () => fnReducer(startState(fnReducer), { type: 'callback', arg: 'x', now: NOW }),
      RangeError,
    );

    const missingInitial = createWizardReducer({ initialStep: 'notRegistered', now: NOW });
    assert.throws(() => missingInitial(null, { type: 'start', now: NOW }), RangeError);
  });

  test('reduce validates state and event shapes', () => {
    const reducer = makeReducer();
    assert.throws(() => reducer(null, null), TypeError);
    assert.throws(() => reducer(null, []), TypeError);
    assert.throws(() => reducer(null, { type: '' }), TypeError);
    assert.throws(() => reducer(null, { type: 'bogus' }), RangeError);
    assert.throws(() => reducer([], { type: 'text', text: 'x' }), TypeError);
    assert.throws(() => reducer({ data: {} }, { type: 'text', text: 'x' }), TypeError);
    assert.throws(() => reducer({ step: 'step1', data: [] }, { type: 'text', text: 'x' }), TypeError);
    assert.throws(
      () => reducer({ step: 'step1', data: {}, history: 'nope' }, { type: 'text', text: 'x' }),
      TypeError,
    );
    assert.throws(
      () => reducer({ step: 'step1', data: {}, history: [''] }, { type: 'text', text: 'x' }),
      TypeError,
    );
    assert.throws(
      () => reducer({ step: 'step1', data: {}, updatedAt: 'bad' }, { type: 'text', text: 'x' }),
      TypeError,
    );
    assert.throws(() => reducer(null, { type: 'start', now: 'bad' }), TypeError);
  });

  test('reducer falls back to current unix seconds when no clock is provided', () => {
    const reducer = createWizardReducer({ steps: makeSteps() });
    const result = reducer(null, { type: 'start', user: USER });
    const expected = Math.floor(Date.now() / 1000);
    assert.ok(result.stateOut.updatedAt <= expected);
    assert.ok(result.stateOut.updatedAt >= expected - 2);
    assert.equal(Number.isInteger(result.stateOut.updatedAt), true);
  });
});

// ---------------------------------------------------------------------------
// Full wizard flow: steps 1–7 + timezone sub-dialog + filters editor
// ---------------------------------------------------------------------------

describe('reducer transitions for wizard steps 1–7, timezone and filters', () => {
  test('full flow visits all 7 steps with timezone return and filters editor', () => {
    const reducer = makeReducer();
    const started = reducer(null, { type: 'start', user: USER, now: NOW });
    let state = started.stateOut;

    // Step 1 -> step 2 via channel text.
    let result = reducer(state, { type: 'text', text: 'Details MemeZone', user: USER, now: NOW + 1 });
    state = result.stateOut;
    assert.equal(state.step, 'step2');
    assert.deepEqual(state.history, ['step1']);
    assert.deepEqual(state.data, { channel: 'Details MemeZone' });
    assert.equal(state.updatedAt, NOW + 1);
    expectSingleRender(result, 'step2');
    assert.equal(result.actions[0].type, 'saveState');
    assert.equal(result.actions[0].storage, 'kv');

    // Step 2 -> step 3 via callback.
    result = reducer(state, { type: 'callback', arg: 'next', user: USER, now: NOW + 2 });
    state = result.stateOut;
    assert.equal(state.step, 'step3');
    assert.deepEqual(state.history, ['step1', 'step2']);
    assert.equal(state.data.channel, 'Details MemeZone');
    expectSingleRender(result, 'step3');

    // Step 3 -> step 4 via post text.
    result = reducer(state, { type: 'text', text: 'Launch post', user: USER, now: NOW + 3 });
    state = result.stateOut;
    assert.equal(state.step, 'step4');
    assert.deepEqual(state.history, ['step1', 'step2', 'step3']);
    assert.equal(state.data.post, 'Launch post');

    // Step 4 -> step 5 via typed winner count.
    result = reducer(state, { type: 'text', text: '10', user: USER, now: NOW + 4 });
    state = result.stateOut;
    assert.equal(state.step, 'step5');
    assert.equal(state.data.winners, 10);

    // Step 5 Schedule without saved timezone -> timezone sub-dialog.
    result = reducer(state, { type: 'callback', arg: 'schedule', user: USER, now: NOW + 5 });
    state = result.stateOut;
    assert.equal(state.step, TIMEZONE_STEP);
    assert.equal(state.data.wantSchedule, true);
    assert.deepEqual(state.history, ['step1', 'step2', 'step3', 'step4', 'step5']);
    expectSingleRender(result, TIMEZONE_STEP);

    // Timezone sub-dialog returns to step 5 with data intact.
    result = reducer(state, { type: 'text', text: '14:30', user: USER, now: NOW + 6 });
    state = result.stateOut;
    assert.equal(state.step, 'step5');
    assert.equal(state.data.tzOffsetMin, 210);
    assert.equal(state.data.wantSchedule, true);
    assert.equal(state.data.winners, 10);
    assert.equal(state.data.channel, 'Details MemeZone');
    assert.deepEqual(state.history, ['step1', 'step2', 'step3', 'step4']);
    assert.equal(state.updatedAt, NOW + 6);
    expectSingleRender(result, 'step5');

    // Step 5 Schedule with saved tz -> step 6.
    result = reducer(state, { type: 'callback', arg: 'schedule', user: USER, now: NOW + 7 });
    state = result.stateOut;
    assert.equal(state.step, 'step6');
    assert.equal(state.data.scheduledAt, 123);
    assert.deepEqual(state.history, ['step1', 'step2', 'step3', 'step4', 'step5']);

    // Step 6 -> step 7 via join button style.
    result = reducer(state, { type: 'callback', arg: 'green', user: USER, now: NOW + 8 });
    state = result.stateOut;
    assert.equal(state.step, 'step7');
    assert.equal(state.data.joinBtnText, 'Claim');
    assert.equal(state.data.joinBtnStyle, 'green');

    // Step 7 toggle stays on step 7 and updates data.
    result = reducer(state, { type: 'callback', arg: 'count', user: USER, now: NOW + 9 });
    state = result.stateOut;
    assert.equal(state.step, 'step7');
    assert.equal(state.data.endCondition, 'by_count');
    assert.equal(state.updatedAt, NOW + 9);
    expectSingleRender(result, 'step7');

    // Step 7 -> filters editor sub-dialog.
    result = reducer(state, { type: 'callback', arg: 'filters', user: USER, now: NOW + 10 });
    state = result.stateOut;
    assert.equal(state.step, FILTERS_STEP);
    assert.equal(state.data.filtersOpen, true);
    assert.equal(state.history[state.history.length - 1], 'step7');

    // Filters editor toggle stays; done pops back with data intact.
    result = reducer(state, { type: 'callback', arg: 'toggle', user: USER, now: NOW + 11 });
    state = result.stateOut;
    assert.equal(state.step, FILTERS_STEP);
    assert.equal(state.data.premiumOnly, true);

    result = reducer(state, { type: 'callback', arg: 'done', user: USER, now: NOW + 12 });
    state = result.stateOut;
    assert.equal(state.step, 'step7');
    assert.equal(state.data.filtersDone, true);
    assert.equal(state.data.premiumOnly, true);
    assert.equal(state.data.channel, 'Details MemeZone');
    assert.equal(state.data.winners, 10);
    assert.equal(state.data.tzOffsetMin, 210);
    assert.equal(state.history[state.history.length - 1], 'step6');
    expectSingleRender(result, 'step7');

    // Step 7 By time -> timezone sub-dialog from step 7, then back.
    result = reducer(state, { type: 'callback', arg: 'time', user: USER, now: NOW + 13 });
    state = result.stateOut;
    assert.equal(state.step, TIMEZONE_STEP);
    assert.equal(state.data.endCondition, 'by_time');
    assert.equal(state.history[state.history.length - 1], 'step7');

    result = reducer(state, { type: 'text', text: '09:00', user: USER, now: NOW + 14 });
    state = result.stateOut;
    assert.equal(state.step, 'step7');
    assert.equal(state.data.tzOffsetMin, 210);
    assert.equal(state.data.endCondition, 'by_time');
    assert.equal(state.history[state.history.length - 1], 'step6');

    // Step 7 free-text result stays with data.
    result = reducer(state, { type: 'text', text: 'tomorrow 18:00', user: USER, now: NOW + 15 });
    state = result.stateOut;
    assert.equal(state.step, 'step7');
    assert.equal(state.data.endAt, 'tomorrow 18:00');

    // Step 6 text input uses the `advance` alias.
    result = reducer(state, { type: 'back', user: USER, now: NOW + 16 });
    state = result.stateOut;
    assert.equal(state.step, 'step6');
    result = reducer(state, { type: 'text', text: 'Take part', user: USER, now: NOW + 17 });
    state = result.stateOut;
    assert.equal(state.step, 'step7');
    assert.equal(state.data.joinBtnText, 'Take part');
    assert.deepEqual(new Set(state.history), new Set(['step1', 'step2', 'step3', 'step4', 'step5', 'step6']));
  });

  test('every step transition can also be driven by callbacks on the same state', () => {
    const reducer = makeReducer();
    let state = startState(reducer);
    state = reducer(state, { type: 'callback', arg: 'pick', now: NOW + 1 }).stateOut;
    assert.equal(state.step, 'step2');
    state = reducer(state, { type: 'callback', arg: 'nextTrue', now: NOW + 2 }).stateOut;
    assert.equal(state.step, 'step3');
    state = reducer(state, { type: 'text', text: 'post', now: NOW + 3 }).stateOut;
    assert.equal(state.step, 'step4');
    state = reducer(state, { type: 'callback', arg: '3', now: NOW + 4 }).stateOut;
    assert.equal(state.step, 'step5');
    state = reducer(state, { type: 'callback', arg: 'rightAway', now: NOW + 5 }).stateOut;
    assert.equal(state.step, 'step6');
    state = reducer(state, { type: 'callback', arg: 'both', now: NOW + 6 }).stateOut;
    assert.equal(state.step, 'step7');
    assert.equal(state.data.joinBtnStyle, undefined);
    state = reducer(state, { type: 'callback', arg: 'filters', now: NOW + 7 }).stateOut;
    assert.equal(state.step, 'filters');
    state = reducer(state, { type: 'callback', arg: 'back', now: NOW + 8 }).stateOut;
    assert.equal(state.step, 'step7');
    state = reducer(state, { type: 'callback', arg: 'back', now: NOW + 9 }).stateOut;
    assert.equal(state.step, 'step6');
  });
});

// ---------------------------------------------------------------------------
// Back navigation, parse errors, invalid transitions, cancellation
// ---------------------------------------------------------------------------

describe('back navigation and error handling', () => {
  test('Back pops the previous step with data intact and stops at the root', () => {
    const reducer = makeReducer();
    const state = {
      step: 'step3',
      data: { channel: 'c', subs: ['s'], post: 'p' },
      history: ['step1', 'step2'],
      updatedAt: NOW,
    };
    const back1 = reducer(state, { type: 'back', user: USER, now: NOW + 1 });
    assert.equal(back1.stateOut.step, 'step2');
    assert.deepEqual(back1.stateOut.data, state.data);
    assert.deepEqual(back1.stateOut.history, ['step1']);
    assert.equal(back1.stateOut.updatedAt, NOW + 1);
    assert.deepEqual(back1.actions.map((action) => action.type), ['saveState', 'render']);
    expectSingleRender(back1, 'step2');

    const back2 = reducer(back1.stateOut, { type: 'back', user: USER, now: NOW + 2 });
    assert.equal(back2.stateOut.step, 'step1');
    assert.deepEqual(back2.stateOut.data, state.data);
    assert.deepEqual(back2.stateOut.history, []);

    const root = reducer(back2.stateOut, { type: 'back', user: USER, now: NOW + 3 });
    assert.equal(root.stateOut.step, 'step1');
    assert.deepEqual(root.stateOut.data, state.data);
    assert.deepEqual(root.stateOut.history, []);
    assert.equal(root.stateOut.updatedAt, NOW + 2);
    assert.deepEqual(root.actions.map((action) => action.type), ['render']);
  });

  test('handler back directive updates data before popping; root back with patch saves', () => {
    const reducer = makeReducer();
    const state = {
      step: 'step3',
      data: { channel: 'c' },
      history: ['step1', 'step2'],
      updatedAt: NOW,
    };
    const fromStep3 = reducer(state, { type: 'text', text: 'back', now: NOW + 1 });
    assert.equal(fromStep3.stateOut.step, 'step2');
    assert.equal(fromStep3.stateOut.data.post, 'backed');
    assert.equal(fromStep3.stateOut.data.channel, 'c');
    assert.equal(fromStep3.actions[0].type, 'saveState');

    const rootState = {
      step: 'step1',
      data: { channel: 'c' },
      history: [],
      updatedAt: NOW,
    };
    const patched = reducer(rootState, { type: 'callback', arg: 'rootBackPatch', now: NOW + 2 });
    assert.equal(patched.stateOut.step, 'step1');
    assert.equal(patched.stateOut.data.s1, 'root-back');
    assert.equal(patched.stateOut.data.channel, 'c');
    assert.equal(patched.stateOut.updatedAt, NOW + 2);
    assert.equal(patched.actions[0].type, 'saveState');

    const plain = reducer(rootState, { type: 'callback', arg: 'rootBack', now: NOW + 3 });
    assert.equal(plain.stateOut.updatedAt, NOW);
    assert.deepEqual(plain.actions.map((action) => action.type), ['render']);
  });

  test('parse failure on text keeps the step and re-renders with errorKey', () => {
    const reducer = makeReducer();
    const state = startState(reducer);
    for (const text of ['fail', 'fail-next']) {
      const result = reducer(state, { type: 'text', text, user: USER, now: NOW + 1 });
      assert.equal(result.stateOut.step, 'step1');
      assert.deepEqual(result.stateOut.data, {});
      assert.deepEqual(result.stateOut.history, []);
      assert.equal(result.stateOut.updatedAt, NOW);
      assert.deepEqual(result.actions.map((action) => action.type), ['render']);
      const render = expectSingleRender(result, 'step1', 'wiz.step1.error');
      assert.equal(render.screen.errorKey, 'wiz.step1.error');
    }
  });

  test('parse failure with a data patch persists it but still does not advance', () => {
    const reducer = makeReducer();
    const state = startState(reducer);
    const result = reducer(state, { type: 'text', text: 'fail-patch', user: USER, now: NOW + 1 });
    assert.equal(result.stateOut.step, 'step1');
    assert.equal(result.stateOut.data.attempts, 1);
    assert.equal(result.stateOut.updatedAt, NOW + 1);
    assert.deepEqual(result.actions.map((action) => action.type), ['saveState', 'render']);
    expectSingleRender(result, 'step1', 'wiz.step1.error');
  });

  test('parse failure on callbacks keeps the step even when a transition is requested', () => {
    const reducer = makeReducer();
    const state = {
      step: 'step7',
      data: { channel: 'c' },
      history: ['step1'],
      updatedAt: NOW,
    };
    const fail = reducer(state, { type: 'callback', arg: 'bad', now: NOW + 1 });
    assert.equal(fail.stateOut.step, 'step7');
    assert.equal(fail.stateOut.data.channel, 'c');
    assert.equal(fail.stateOut.updatedAt, NOW);
    assert.deepEqual(fail.actions.map((action) => action.type), ['render']);
    expectSingleRender(fail, 'step7', 'wiz.step7.error');

    const badPatch = reducer(state, { type: 'callback', arg: 'bad-patch', now: NOW + 2 });
    assert.equal(badPatch.stateOut.step, 'step7');
    assert.equal(badPatch.stateOut.data.badAttempt, true);
    assert.deepEqual(badPatch.actions.map((action) => action.type), ['saveState', 'render']);
    expectSingleRender(badPatch, 'step7', 'wiz.step7.error');

    const filtersState = {
      step: FILTERS_STEP,
      data: {},
      history: ['step7'],
      updatedAt: NOW,
    };
    const filtersFail = reducer(filtersState, { type: 'callback', arg: 'fail', now: NOW + 3 });
    assert.equal(filtersFail.stateOut.step, FILTERS_STEP);
    expectSingleRender(filtersFail, FILTERS_STEP, 'wiz.filters.error');

    const tzState = {
      step: TIMEZONE_STEP,
      data: {},
      history: ['step5'],
      updatedAt: NOW,
    };
    const tzFail = reducer(tzState, { type: 'text', text: 'fail-next', now: NOW + 4 });
    assert.equal(tzFail.stateOut.step, TIMEZONE_STEP);
    expectSingleRender(tzFail, TIMEZONE_STEP, 'wiz.tz.error');
  });

  test('invalid text at steps 2/4/5/6 and invalid callbacks stay on the step', () => {
    const reducer = makeReducer();
    const cases = [
      ['step2', { type: 'text', text: 'fail' }, 'wiz.step2.error'],
      ['step4', { type: 'text', text: 'fail' }, 'wiz.step4.error'],
      ['step5', { type: 'text', text: 'fail' }, 'wiz.step5.error'],
      ['step6', { type: 'text', text: 'fail' }, 'wiz.step6.error'],
      [TIMEZONE_STEP, { type: 'callback', arg: 'other' }, 'wiz.tz.error'],
    ];
    for (const [step, event, errorKey] of cases) {
      const state = { step, data: { channel: 'c' }, history: [], updatedAt: NOW };
      const result = reducer(state, { ...event, now: NOW + 1 });
      assert.equal(result.stateOut.step, step, step);
      assert.deepEqual(result.stateOut.data, { channel: 'c' }, step);
      expectSingleRender(result, step, errorKey);
    }
    const step4Patch = reducer(
      { step: 'step4', data: {}, history: [], updatedAt: NOW },
      { type: 'text', text: 'fail-patch', now: NOW + 1 },
    );
    assert.equal(step4Patch.stateOut.step, 'step4');
    assert.equal(step4Patch.stateOut.data.winnersAttempt, 2);
    assert.deepEqual(step4Patch.actions.map((a) => a.type), ['saveState', 'render']);
  });

  test('null/undefined handler results stay and re-render without saving', () => {
    const reducer = makeReducer();
    const state = { step: 'step1', data: { a: 1 }, history: [], updatedAt: NOW };
    for (const text of ['noop']) {
      const result = reducer(state, { type: 'text', text, now: NOW + 1 });
      assert.deepEqual(result.stateOut, state);
      assert.equal(result.stateOut.updatedAt, NOW);
      expectSingleRender(result, 'step1');
    }
    const step3Null = reducer(
      { step: 'step3', data: {}, history: [], updatedAt: NOW },
      { type: 'callback', arg: 'other', now: NOW + 1 },
    );
    assert.equal(step3Null.stateOut.step, 'step3');
    assert.equal(step3Null.actions.length, 1);
  });

  test('data patches on stay update state and bump updatedAt with save action', () => {
    const reducer = makeReducer();
    const state = { step: 'step2', data: { a: 1 }, history: [], updatedAt: NOW };
    const result = reducer(state, { type: 'text', text: 'stay', now: NOW + 5 });
    assert.equal(result.stateOut.step, 'step2');
    assert.deepEqual(result.stateOut.data, { a: 1, subs: ['stay'] });
    assert.equal(result.stateOut.updatedAt, NOW + 5);
    assert.deepEqual(result.actions.map((a) => a.type), ['saveState', 'render']);
    expectSingleRender(result, 'step2');

    const step3 = reducer(
      { step: 'step3', data: {}, history: [], updatedAt: NOW },
      { type: 'callback', arg: 'stay', now: NOW + 6 },
    );
    assert.equal(step3.stateOut.data.s3cb, true);
    assert.equal(step3.actions[0].type, 'saveState');

    const emptyPatch = reducer(
      state,
      { type: 'callback', arg: 'emptyPatch', now: NOW + 7 },
    );
    assert.equal(emptyPatch.stateOut.step, 'step3');
    assert.equal(emptyPatch.stateOut.updatedAt, NOW + 7);
  });

  test('invalid transitions and malformed handler results are rejected', () => {
    const reducer = makeReducer();
    const state = startState(reducer);
    assert.throws(
      () => reducer(state, { type: 'text', text: 'skip', now: NOW + 1 }),
      RangeError,
    );
    assert.throws(
      () => reducer(state, { type: 'text', text: 'unknown', now: NOW + 1 }),
      RangeError,
    );
    const step4 = { step: 'step4', data: {}, history: [], updatedAt: NOW };
    assert.throws(
      () => reducer(step4, { type: 'callback', arg: 'invalid', now: NOW + 1 }),
      RangeError,
    );
    const step6 = { step: 'step6', data: {}, history: [], updatedAt: NOW };
    assert.throws(
      () => reducer(step6, { type: 'callback', arg: 'invalid', now: NOW + 1 }),
      RangeError,
    );
    const step7 = { step: 'step7', data: {}, history: [], updatedAt: NOW };
    for (const arg of ['skipMain', 'noNextTrue', 'unknown']) {
      assert.throws(
        () => reducer(step7, { type: 'callback', arg, now: NOW + 1 }),
        RangeError,
      );
    }
    for (const arg of ['badNextValue', 'badData', 'badErrorKey', 'nonObject']) {
      assert.throws(
        () => reducer(step7, { type: 'callback', arg, now: NOW + 1 }),
        TypeError,
      );
    }
    const step1 = state;
    const badHandler = {
      ...step1,
      step: 'badStep',
    };
    assert.throws(
      () => makeReducer({ steps: { badStep: { render() { return {}; }, onText() { return 5; }, onCallback() {} } } })
        .call(null, badHandler, { type: 'text', text: 'x', now: NOW }),
      TypeError,
    );
  });

  test('cancel and deleteDraft directives/events clear state', () => {
    const reducer = makeReducer();
    const state = startState(reducer);
    const cancelled = reducer(state, { type: 'callback', arg: 'cancel', now: NOW + 1 });
    assert.deepEqual(cancelled, {
      stateOut: null,
      actions: [{ type: 'deleteState', reason: 'cancelled' }],
    });
    const deleted = reducer(state, { type: 'callback', arg: 'delete', now: NOW + 1 });
    assert.deepEqual(deleted, {
      stateOut: null,
      actions: [{ type: 'deleteState', reason: 'deleted' }],
    });
    assert.deepEqual(reducer(state, { type: 'cancel', now: NOW + 1 }), cancelled);
    assert.deepEqual(reducer(state, { type: 'deleteDraft', now: NOW + 1 }), deleted);
    assert.deepEqual(reducer(null, { type: 'cancel', now: NOW + 1 }), {
      stateOut: null,
      actions: [],
    });
    assert.deepEqual(reducer(null, { type: 'deleteDraft', now: NOW + 1 }), {
      stateOut: null,
      actions: [],
    });
    assert.deepEqual(reducer(null, { type: 'text', text: 'x', now: NOW + 1 }), {
      stateOut: null,
      actions: [],
    });
    assert.deepEqual(reducer(null, { type: 'callback', arg: 'x', now: NOW + 1 }), {
      stateOut: null,
      actions: [],
    });
    const step5 = { step: 'step5', data: {}, history: [], updatedAt: NOW };
    assert.deepEqual(reducer(step5, { type: 'callback', arg: 'cancel', now: NOW + 1 }), cancelled);
  });

  test('expired state is cleared on input, back and cancelReplace events', () => {
    const reducer = makeReducer();
    const stale = {
      step: 'step1',
      data: { channel: 'old' },
      history: ['step0'],
      updatedAt: NOW - WIZARD_TTL_SEC - 1,
    };
    const expected = {
      stateOut: null,
      actions: [{ type: 'deleteState', reason: 'expired' }],
    };
    assert.deepEqual(reducer(stale, { type: 'text', text: 'x', now: NOW }), expected);
    assert.deepEqual(reducer(stale, { type: 'callback', arg: 'x', now: NOW }), expected);
    assert.deepEqual(reducer(stale, { type: 'back', now: NOW }), expected);
    assert.deepEqual(reducer(stale, { type: 'cancelReplace', now: NOW }), expected);

    // Exactly 24 h old is not yet "older than 24 h".
    const boundary = { ...stale, updatedAt: NOW - WIZARD_TTL_SEC };
    const result = reducer(boundary, { type: 'text', text: 'stay', now: NOW });
    assert.equal(result.stateOut.step, 'step1');
    assert.equal(result.stateOut.updatedAt, NOW);
  });

  test('raw legacy {step,data} states are normalized with empty history', () => {
    const reducer = makeReducer();
    const raw = { step: 'step1', data: { channel: 'legacy' } };
    const result = reducer(raw, { type: 'text', text: 'stay', now: NOW });
    assert.equal(result.stateOut.step, 'step1');
    assert.deepEqual(result.stateOut.history, []);
    assert.equal(result.stateOut.updatedAt, NOW);
    assert.equal(result.stateOut.data.s1, 'stay');
  });

  test('spill-sized transition data emits the spill storage decision', () => {
    const reducer = makeReducer();
    const state = {
      step: 'step3',
      data: {},
      history: ['step1', 'step2'],
      updatedAt: NOW,
    };
    const result = reducer(state, { type: 'text', text: 'spill', now: NOW + 1 });
    assert.equal(result.stateOut.step, 'step4');
    assert.equal(result.stateOut.data.blob.length, DRAFT_SPILL_BYTES);
    assert.equal(result.actions[0].type, 'saveState');
    assert.equal(result.actions[0].storage, 'spill');

    const small = reducer(
      { step: 'step3', data: {}, history: [], updatedAt: NOW },
      { type: 'text', text: 'small post', now: NOW + 2 },
    );
    assert.equal(small.actions[0].storage, 'kv');
  });
});

// ---------------------------------------------------------------------------
// kv-backed store adapter (fsmStore.js)
// ---------------------------------------------------------------------------

describe('fsmStore kv adapter', () => {
  function fakeKv(initialEntries = []) {
    const map = new Map(initialEntries);
    const calls = [];
    return {
      map,
      calls,
      kv: {
        async get(key) {
          calls.push(['get', key]);
          return map.has(key) ? map.get(key) : null;
        },
        async set(key, value, options) {
          calls.push(['set', key, value, options]);
          map.set(key, value);
          return true;
        },
        async delete(key) {
          calls.push(['delete', key]);
          return map.delete(key);
        },
      },
    };
  }

  test('createFsmStore reads/writes/deletes via KEYS.fsmKey and TTL.fsmKey', async () => {
    const fake = fakeKv();
    const store = createFsmStore(fake.kv);
    assert.equal(Object.isFrozen(store), true);
    assert.equal(await store.getState(12345), null);
    assert.equal(await store.getState(12345), null);

    const state = { step: 'step1', data: { a: 1 }, history: [], updatedAt: NOW };
    assert.equal(await store.saveState(12345, state), true);
    const expectedKey = KEYS.fsmKey(12345);
    assert.equal(expectedKey, 'fsm:12345');
    assert.ok(expectedKey.length <= 128);
    assert.equal(TTL.fsmKey, 24 * 60 * 60);
    assert.deepEqual(fake.map.get(expectedKey), state);
    const lastSet = fake.calls.find((call) => call[0] === 'set');
    assert.deepEqual(lastSet[3], { ttl: TTL.fsmKey });

    assert.deepEqual(await store.getState(12345), state);
    assert.equal(await store.deleteState(12345), true);
    assert.equal(await store.deleteState(12345), false);
    assert.equal(fake.map.has(expectedKey), false);
  });

  test('named getState/saveState/deleteState accept injected kv clients', async () => {
    const fake = fakeKv();
    const state = { step: 'step2', data: {}, history: ['step1'], updatedAt: NOW };
    await saveState(fake.kv, 777, state);
    assert.deepEqual(await getState(fake.kv, 777), state);
    assert.deepEqual(await getState(fake.kv, '777'), state);
    assert.equal(await deleteState(fake.kv, 777), true);
    assert.equal(await getState(fake.kv, 777), null);

    const undefinedKv = {
      async get() {
        return undefined;
      },
      async set() {
        return true;
      },
      async delete() {
        return false;
      },
    };
    assert.equal(await getState(undefinedKv, 1), null);
    assert.equal(await deleteState(undefinedKv, 1), false);
  });

  test('rejects malformed kv clients, tgIds and states', async () => {
    assert.throws(() => createFsmStore(null), TypeError);
    assert.throws(() => createFsmStore('kv'), TypeError);
    assert.throws(() => createFsmStore({}), TypeError);
    assert.throws(() => createFsmStore({ get() {}, set() {} }), TypeError);

    const fake = fakeKv();
    await assert.rejects(() => getState(null, 1), TypeError);
    await assert.rejects(() => getState({}, 1), TypeError);
    await assert.rejects(() => getState(fake.kv, ''), TypeError);
    await assert.rejects(() => getState(fake.kv, Number.NaN), TypeError);
    await assert.rejects(() => getState(fake.kv, null), TypeError);
    await assert.rejects(() => getState(fake.kv, {}), TypeError);
    await assert.rejects(() => saveState(fake.kv, 1, null), TypeError);
    await assert.rejects(() => saveState(fake.kv, 1, []), TypeError);
    await assert.rejects(() => saveState(fake.kv, 1, 'state'), TypeError);
    await assert.rejects(() => deleteState(null, 1), TypeError);
  });

  test('uses a <=128-char fsm key at the max numeric id', async () => {
    const fake = fakeKv();
    const maxId = '99999999999999999999';
    await createFsmStore(fake.kv).saveState(maxId, { step: 'step1', data: {} });
    const key = fake.calls.find((call) => call[0] === 'set')[1];
    assert.equal(key, `fsm:${maxId}`);
    assert.ok(key.length <= 128);
  });
});
