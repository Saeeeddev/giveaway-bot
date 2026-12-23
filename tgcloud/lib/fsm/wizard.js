// tgcloud/lib/fsm/wizard.js — declarative wizard finite-state machine
// (spec §6.3; task 1.5; QA §3 fsm row).
//
// Pure module: NO sdk imports, NO npm packages, safe to import in pure Node.
// The reducer is `(stateIn, event) -> { stateOut, actions[] }` and owns all
// state transitions; the kv-backed persistence adapter lives in fsmStore.js.
//
// Spec §6.3 contracts implemented here:
//   - one active wizard per user: state is `{ step, data, history, updatedAt }`
//     (the persisted kv key is `fsm:<tgId>` via config KEYS.fsmKey, 24 h TTL);
//   - steps are declarative objects `{ render(user, data), onText(data, text),
//     onCallback(data, arg) }` registered by name;
//   - starting a new wizard replaces the old one, but an active draft requires
//     an explicit confirmReplace event first (`start` returns confirmReplace);
//   - Back pops the previous step with the accumulated `data` intact;
//   - free-text and callback parse failures carry `errorKey` and NEVER advance;
//   - `kvBudget(data)` is the pure `'kv' | 'spill'` decision at ~50 KB (L8);
//   - `isExpired(state, now)` is the 24 h draft-expiry predicate (S §6.3).
//
// Step handler result contract (all fields optional):
//   { data?: object, errorKey?: string|null,
//     next?: string|true, advance?: string,
//     back?: boolean, cancel?: boolean, deleteDraft?: boolean }
// `data` is a shallow patch merged into the accumulated wizard data. `errorKey`
// re-renders the current step and takes precedence over every transition
// directive (a parse failure can never advance). `next: true` advances to the
// canonical next step (step1 -> step2 -> ... -> step7); `next: '<name>'` names a
// registered step allowed by the transition policy. `back: true` pops the
// history stack (used by sub-dialogs to return to their opener with updated
// data). `cancel: true` / `deleteDraft: true` clears the active wizard.
//
// Rendering: every state transition (and every parse-error re-render) emits a
// `{ type: 'render', step, data, errorKey, screen }` action where `screen` is
// the step's `render(user, data, { errorKey })` result. Persistence decisions
// are emitted as `{ type: 'saveState', state, storage: 'kv'|'spill' }` and
// `{ type: 'deleteState', reason }` actions for the handler/store boundary —
// the reducer itself never touches kv.

import { LIMITS } from '../config.js';

/** Canonical main wizard steps in order (spec §8.2 steps 1–7; feature §4.1 A). */
export const WIZARD_STEP_NAMES = Object.freeze([
  'step1',
  'step2',
  'step3',
  'step4',
  'step5',
  'step6',
  'step7',
]);

/** Timezone setup sub-dialog step name (spec §6.3; step 5 / 7b). */
export const TIMEZONE_STEP = 'timezone';

/** Entry-filters editor sub-dialog step name (draft review / edit; task 3.6). */
export const FILTERS_STEP = 'filters';

/** All built-in step names (canonical 7 + sub-dialogs). */
export const WIZARD_ALL_STEP_NAMES = Object.freeze([
  ...WIZARD_STEP_NAMES,
  TIMEZONE_STEP,
  FILTERS_STEP,
]);

/** First wizard step. */
export const DEFAULT_INITIAL_STEP = WIZARD_STEP_NAMES[0];

/** Wizard state lifetime in seconds: 24 h (spec §5.4; §6.3; LIMITS.FSM_TTL_HOURS). */
export const WIZARD_TTL_SEC = LIMITS.FSM_TTL_HOURS * 60 * 60;

/** Draft spill threshold in UTF-8 bytes (~50 KB; spec L8; task 1.5). */
export const DRAFT_SPILL_BYTES = LIMITS.DRAFT_SPILL_BYTES;

/** kv budget decision values (task 1.5: kvBudget(data) -> 'kv' | 'spill'). */
export const KV_BUDGET = Object.freeze({
  KV: 'kv',
  SPILL: 'spill',
});

/** Reducer event types accepted by `reduce` / `createWizardReducer`. */
export const WIZARD_EVENT_TYPES = Object.freeze({
  START: 'start',
  CONFIRM_REPLACE: 'confirmReplace',
  CANCEL_REPLACE: 'cancelReplace',
  TEXT: 'text',
  CALLBACK: 'callback',
  BACK: 'back',
  CANCEL: 'cancel',
  DELETE_DRAFT: 'deleteDraft',
});

const STEP_NAME_RE = /^[A-Za-z][A-Za-z0-9_.-]*$/;

/** @type {Map<string, object>} */
const stepRegistry = new Map();

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireStepName(name, label = 'step name') {
  if (typeof name !== 'string' || name.length === 0 || name.length > 64) {
    throw new TypeError(`${label} must be a non-empty string up to 64 chars`);
  }
  if (!STEP_NAME_RE.test(name)) {
    throw new TypeError(`invalid ${label}: ${name}`);
  }
  return name;
}

function requireFiniteNumber(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${label} must be a finite number`);
  }
  return value;
}

function unixSeconds(value) {
  return Math.floor(value);
}

/**
 * Measure a JSON-serializable value in UTF-8 bytes, matching what kv stores
 * (L8). Throws TypeError when the value cannot be represented (undefined /
 * function / symbol at top level or circular references).
 * @param {unknown} value
 * @returns {number}
 */
export function kvByteLength(value) {
  const json = JSON.stringify(value);
  if (typeof json !== 'string') {
    throw new TypeError('value must be JSON-serializable');
  }
  let bytes = 0;
  for (let i = 0; i < json.length; i += 1) {
    const code = json.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < json.length) {
      const low = json.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Pure spill decision: `'spill'` when the JSON payload exceeds the ~50 KB
 * threshold, `'kv'` at or below it (spec L8; spec §5.4 `fsm`/`draft` rows).
 * @param {unknown} data wizard data payload to persist
 * @returns {'kv'|'spill'}
 */
export function kvBudget(data) {
  return kvByteLength(data) > DRAFT_SPILL_BYTES ? KV_BUDGET.SPILL : KV_BUDGET.KV;
}

/**
 * 24 h draft-expiry predicate (spec §6.3: sweep drops FSM states older than
 * 24 h; sweepStaleWizards). A state without a numeric `updatedAt` cannot be
 * proven stale here, so it is not expired (the kv TTL still bounds it).
 * @param {object|null|undefined} state wizard state
 * @param {number} now unix seconds
 * @param {number} [ttlSec] lifetime seconds (default 24 h)
 * @returns {boolean} true when `now - updatedAt > ttlSec`
 */
export function isExpired(state, now, ttlSec = WIZARD_TTL_SEC) {
  requireFiniteNumber(now, 'now');
  requireFiniteNumber(ttlSec, 'ttlSec');
  if (ttlSec <= 0) throw new RangeError('ttlSec must be positive');
  if (state === null || state === undefined) return false;
  if (!isPlainObject(state)) throw new TypeError('state must be an object or null');
  const rawUpdatedAt = state.updatedAt;
  const updatedAt =
    rawUpdatedAt instanceof Date
      ? Number.isFinite(rawUpdatedAt.getTime())
        ? Math.floor(rawUpdatedAt.getTime() / 1000)
        : null
      : typeof rawUpdatedAt === 'number' && Number.isFinite(rawUpdatedAt)
        ? unixSeconds(rawUpdatedAt)
        : null;
  if (updatedAt === null) return false;
  return unixSeconds(now) - updatedAt > ttlSec;
}

/** Validate and freeze a declarative step definition. */
export function defineStep(definition) {
  if (!isPlainObject(definition)) {
    throw new TypeError('defineStep expects a step definition object');
  }
  for (const key of ['render', 'onText', 'onCallback']) {
    if (typeof definition[key] !== 'function') {
      throw new TypeError(`step.${key} must be a function`);
    }
  }
  return Object.freeze({ ...definition });
}

/**
 * Register a declarative step by name (spec §6.3 step registry pattern).
 * @param {string} name
 * @param {{render: Function, onText: Function, onCallback: Function}} definition
 * @returns {object} frozen registered definition
 */
export function registerStep(name, definition) {
  const stepName = requireStepName(name);
  const entry = defineStep(definition);
  if (stepRegistry.has(stepName)) {
    throw new RangeError(`wizard step already registered: ${stepName}`);
  }
  stepRegistry.set(stepName, entry);
  return entry;
}

/** @param {string} name @returns {boolean} */
export function hasStep(name) {
  return typeof name === 'string' && stepRegistry.has(name);
}

/**
 * Look up a registered step.
 * @param {string} name
 * @returns {{render: Function, onText: Function, onCallback: Function}}
 */
export function getStep(name) {
  const entry = typeof name === 'string' ? stepRegistry.get(name) : undefined;
  if (!entry) throw new RangeError(`unknown wizard step: ${String(name)}`);
  return entry;
}

/** Registered step names in registration order. */
export function listSteps() {
  return [...stepRegistry.keys()];
}

/**
 * Remove a registered step.
 * @param {string} name
 * @returns {boolean} whether it existed
 */
export function unregisterStep(name) {
  return typeof name === 'string' && stepRegistry.delete(name);
}

/**
 * Create a fresh wizard state object.
 * @param {{step?: string, data?: object, history?: string[], updatedAt?: number}} [options]
 */
export function createInitialState(options = {}) {
  if (!isPlainObject(options)) {
    throw new TypeError('createInitialState expects an options object');
  }
  const step = options.step === undefined ? DEFAULT_INITIAL_STEP : requireStepName(options.step);
  const data = options.data === undefined ? {} : options.data;
  if (!isPlainObject(data)) throw new TypeError('state data must be an object');
  const history = options.history === undefined ? [] : options.history;
  if (!Array.isArray(history) || history.some((item) => typeof item !== 'string' || item.length === 0)) {
    throw new TypeError('state history must be an array of step names');
  }
  const updatedAt = options.updatedAt === undefined ? null : unixSeconds(requireFiniteNumber(options.updatedAt, 'updatedAt'));
  return {
    step,
    data: { ...data },
    history: [...history],
    updatedAt,
  };
}

function normalizeState(stateIn) {
  if (stateIn === null || stateIn === undefined) return null;
  if (!isPlainObject(stateIn)) {
    throw new TypeError('wizard state must be an object or null');
  }
  if (typeof stateIn.step !== 'string' || stateIn.step.length === 0) {
    throw new TypeError('wizard state.step must be a non-empty string');
  }
  const data = stateIn.data === undefined ? {} : stateIn.data;
  if (!isPlainObject(data)) throw new TypeError('wizard state.data must be an object');
  const history = stateIn.history === undefined ? [] : stateIn.history;
  if (!Array.isArray(history) || history.some((item) => typeof item !== 'string' || item.length === 0)) {
    throw new TypeError('wizard state.history must be an array of step names');
  }
  let updatedAt = null;
  if (stateIn.updatedAt !== undefined && stateIn.updatedAt !== null) {
    updatedAt = unixSeconds(requireFiniteNumber(stateIn.updatedAt, 'state.updatedAt'));
  }
  return {
    step: stateIn.step,
    data: { ...data },
    history: [...history],
    updatedAt,
  };
}

function normalizeDirective(result) {
  if (result === null || result === undefined) return {};
  if (!isPlainObject(result)) {
    throw new TypeError('wizard step handler must return an object or null');
  }
  if (result.data !== undefined && !isPlainObject(result.data)) {
    throw new TypeError('wizard directive data must be an object');
  }
  const errorKey = result.errorKey;
  if (errorKey !== undefined && errorKey !== null) {
    if (typeof errorKey !== 'string' || errorKey.length === 0) {
      throw new TypeError('wizard directive errorKey must be a non-empty string or null');
    }
  }
  const nextValue =
    result.next !== undefined && result.next !== null
      ? result.next
      : result.advance !== undefined && result.advance !== null
        ? result.advance
        : undefined;
  if (nextValue !== undefined && nextValue !== true && typeof nextValue !== 'string') {
    throw new TypeError('wizard directive next/advance must be a step name or true');
  }
  if (typeof nextValue === 'string' && nextValue.length === 0) {
    throw new TypeError('wizard directive next/advance must not be empty');
  }
  return result;
}

function validateCustomTransitions(transitions) {
  if (transitions === undefined || transitions === null) return null;
  if (typeof transitions === 'function') return transitions;
  if (!isPlainObject(transitions)) {
    throw new TypeError('transitions must be a function or an object map');
  }
  for (const [from, allowed] of Object.entries(transitions)) {
    requireStepName(from, 'transition source');
    if (typeof allowed !== 'string' && !Array.isArray(allowed)) {
      throw new TypeError(`transitions.${from} must be a step name or array of step names`);
    }
    const names = Array.isArray(allowed) ? allowed : [allowed];
    for (const target of names) requireStepName(target, 'transition target');
  }
  return transitions;
}

function normalizeFactorySteps(steps) {
  if (steps === undefined || steps === null) return null;
  const map = new Map();
  if (steps instanceof Map) {
    for (const [name, definition] of steps.entries()) {
      const stepName = requireStepName(name);
      map.set(stepName, defineStep(definition));
    }
    return map;
  }
  if (!isPlainObject(steps)) {
    throw new TypeError('steps option must be an object or Map');
  }
  for (const [name, definition] of Object.entries(steps)) {
    const stepName = requireStepName(name);
    map.set(stepName, defineStep(definition));
  }
  return map;
}

function canonicalNext(stepName) {
  const index = WIZARD_STEP_NAMES.indexOf(stepName);
  if (index === -1 || index === WIZARD_STEP_NAMES.length - 1) return null;
  return WIZARD_STEP_NAMES[index + 1];
}

/**
 * Create a wizard reducer bound to a step registry / transition policy.
 * Omit `steps` to use the module-level registry populated by `registerStep`
 * (the pattern Phase 2/3 handlers use after importing their step modules).
 *
 * @param {{
 *   steps?: object|Map<string, object>,
 *   initialStep?: string,
 *   ttlSec?: number,
 *   transitions?: Function|object,
 *   now?: number|Function,
 * }} [options]
 * @returns {(stateIn: object|null, event: object) => {stateOut: object|null, actions: object[]}}
 */
export function createWizardReducer(options = {}) {
  if (!isPlainObject(options)) {
    throw new TypeError('createWizardReducer expects an options object');
  }
  const initialStep =
    options.initialStep === undefined ? DEFAULT_INITIAL_STEP : requireStepName(options.initialStep);
  const ttlSec =
    options.ttlSec === undefined ? WIZARD_TTL_SEC : requireFiniteNumber(options.ttlSec, 'ttlSec');
  if (ttlSec <= 0) throw new RangeError('ttlSec must be positive');
  const localSteps = normalizeFactorySteps(options.steps);
  const customTransitions = validateCustomTransitions(options.transitions);
  const nowOption = options.now;

  function lookupStep(name) {
    if (localSteps) {
      const entry = localSteps.get(name);
      if (!entry) throw new RangeError(`unknown wizard step: ${String(name)}`);
      return entry;
    }
    return getStep(name);
  }

  function hasRegisteredStep(name) {
    return localSteps ? localSteps.has(name) : hasStep(name);
  }

  function transitionAllowed(from, to) {
    if (typeof customTransitions === 'function') {
      return Boolean(customTransitions(from, to));
    }
    if (customTransitions !== null) {
      const allowed = customTransitions[from];
      if (allowed === undefined) return false;
      return Array.isArray(allowed) ? allowed.includes(to) : allowed === to;
    }
    const fromIndex = WIZARD_STEP_NAMES.indexOf(from);
    const toIndex = WIZARD_STEP_NAMES.indexOf(to);
    if (fromIndex !== -1 && toIndex !== -1) {
      return toIndex === fromIndex + 1;
    }
    return true;
  }

  function resolveNow(event) {
    let raw = event.now;
    if (raw === undefined) {
      if (typeof nowOption === 'function') raw = nowOption();
      else if (nowOption !== undefined) raw = nowOption;
    }
    if (raw === undefined) raw = Math.floor(Date.now() / 1000);
    return unixSeconds(requireFiniteNumber(raw, 'now'));
  }

  function renderAction(stepName, data, user, errorKey) {
    const definition = lookupStep(stepName);
    const screen = definition.render(user, data, { errorKey });
    return {
      type: 'render',
      step: stepName,
      data,
      errorKey,
      screen,
    };
  }

  function saveAction(state) {
    return {
      type: 'saveState',
      state,
      storage: kvBudget(state.data),
    };
  }

  function patchHasKeys(directive) {
    return (
      directive.data !== undefined &&
      isPlainObject(directive.data) &&
      Object.keys(directive.data).length > 0
    );
  }

  function mergedData(state, directive) {
    return patchHasKeys(directive) ? { ...state.data, ...directive.data } : state.data;
  }

  function freshStart(event, now, actions, reason) {
    let initialData = {};
    if (event.data !== undefined) {
      if (!isPlainObject(event.data)) throw new TypeError('start event data must be an object');
      initialData = event.data;
    }
    const stateOut = createInitialState({
      step: initialStep,
      data: initialData,
      updatedAt: now,
    });
    if (reason) actions.push({ type: 'deleteState', reason });
    actions.push(saveAction(stateOut));
    actions.push(renderAction(stateOut.step, stateOut.data, event.user, null));
    return { stateOut, actions };
  }

  function popHistory(state, event, now, directive) {
    const hasPatch = directive ? patchHasKeys(directive) : false;
    const data = directive ? mergedData(state, directive) : state.data;
    if (state.history.length === 0) {
      const stateOut = hasPatch ? { ...state, data, updatedAt: now } : state;
      const actions = [];
      if (hasPatch) actions.push(saveAction(stateOut));
      actions.push(renderAction(stateOut.step, stateOut.data, event.user, null));
      return { stateOut, actions };
    }
    const targetStep = state.history[state.history.length - 1];
    const acyclic = state.history.slice(0, -1);
    const stateOut = {
      step: targetStep,
      data,
      history: acyclic,
      updatedAt: now,
    };
    const actions = [saveAction(stateOut), renderAction(targetStep, data, event.user, null)];
    return { stateOut, actions };
  }

  function applyDirective(state, directive, event, now) {
    const hasPatch = patchHasKeys(directive);
    const data = mergedData(state, directive);
    const errorKey =
      typeof directive.errorKey === 'string' && directive.errorKey.length > 0
        ? directive.errorKey
        : null;

    if (errorKey) {
      const stateOut = hasPatch ? { ...state, data, updatedAt: now } : state;
      const actions = [];
      if (hasPatch) actions.push(saveAction(stateOut));
      actions.push(renderAction(state.step, stateOut.data, event.user, errorKey));
      return { stateOut, actions };
    }

    if (directive.cancel || directive.deleteDraft) {
      return {
        stateOut: null,
        actions: [
          {
            type: 'deleteState',
            reason: directive.deleteDraft && !directive.cancel ? 'deleted' : 'cancelled',
          },
        ],
      };
    }

    if (directive.back) {
      return popHistory(state, event, now, directive);
    }

    const nextValue =
      directive.next !== undefined && directive.next !== null
        ? directive.next
        : directive.advance !== undefined && directive.advance !== null
          ? directive.advance
          : undefined;

    if (nextValue !== undefined) {
      let target;
      if (nextValue === true) {
        target = canonicalNext(state.step);
        if (!target) throw new RangeError(`no next wizard step after: ${state.step}`);
      } else {
        target = nextValue;
      }
      if (!hasRegisteredStep(target)) {
        throw new RangeError(`unknown wizard step: ${String(target)}`);
      }
      if (!transitionAllowed(state.step, target)) {
        throw new RangeError(`wizard transition not allowed: ${state.step} -> ${target}`);
      }
      const stateOut = {
        step: target,
        data,
        history: [...state.history, state.step],
        updatedAt: now,
      };
      return {
        stateOut,
        actions: [saveAction(stateOut), renderAction(target, data, event.user, null)],
      };
    }

    if (!hasPatch) {
      return {
        stateOut: state,
        actions: [renderAction(state.step, state.data, event.user, null)],
      };
    }
    const stateOut = { ...state, data, updatedAt: now };
    return {
      stateOut,
      actions: [saveAction(stateOut), renderAction(stateOut.step, stateOut.data, event.user, null)],
    };
  }

  function handleInput(stateIn, event, kind) {
    const now = resolveNow(event);
    const existing = normalizeState(stateIn);
    if (!existing) return { stateOut: null, actions: [] };
    if (isExpired(existing, now, ttlSec)) {
      return { stateOut: null, actions: [{ type: 'deleteState', reason: 'expired' }] };
    }
    const definition = lookupStep(existing.step);
    const result =
      kind === 'text'
        ? definition.onText(existing.data, event.text)
        : definition.onCallback(existing.data, event.arg);
    const directive = normalizeDirective(result);
    return applyDirective(existing, directive, event, now);
  }

  function reduce(stateIn, event) {
    if (!isPlainObject(event)) throw new TypeError('wizard event must be an object');
    const type = event.type;
    if (typeof type !== 'string' || type.length === 0) {
      throw new TypeError('wizard event.type must be a non-empty string');
    }

    if (type === WIZARD_EVENT_TYPES.START || type === WIZARD_EVENT_TYPES.CONFIRM_REPLACE) {
      const now = resolveNow(event);
      const existing = normalizeState(stateIn);
      const expired = existing ? isExpired(existing, now, ttlSec) : false;
      const confirmed =
        type === WIZARD_EVENT_TYPES.CONFIRM_REPLACE || event.confirmed === true;
      if (existing && !expired && !confirmed) {
        return {
          stateOut: existing,
          actions: [
            {
              type: 'confirmReplace',
              existingStep: existing.step,
              existingData: existing.data,
            },
          ],
        };
      }
      let reason = null;
      if (existing) reason = expired ? 'expired' : 'replaced';
      return freshStart(event, now, [], reason);
    }

    if (type === WIZARD_EVENT_TYPES.CANCEL_REPLACE) {
      const now = resolveNow(event);
      const existing = normalizeState(stateIn);
      if (!existing) return { stateOut: null, actions: [] };
      if (isExpired(existing, now, ttlSec)) {
        return { stateOut: null, actions: [{ type: 'deleteState', reason: 'expired' }] };
      }
      return {
        stateOut: existing,
        actions: [renderAction(existing.step, existing.data, event.user, null)],
      };
    }

    if (type === WIZARD_EVENT_TYPES.TEXT || type === WIZARD_EVENT_TYPES.CALLBACK) {
      return handleInput(stateIn, event, type);
    }

    if (type === WIZARD_EVENT_TYPES.BACK) {
      const now = resolveNow(event);
      const existing = normalizeState(stateIn);
      if (!existing) return { stateOut: null, actions: [] };
      if (isExpired(existing, now, ttlSec)) {
        return { stateOut: null, actions: [{ type: 'deleteState', reason: 'expired' }] };
      }
      return popHistory(existing, event, now, null);
    }

    if (type === WIZARD_EVENT_TYPES.CANCEL || type === WIZARD_EVENT_TYPES.DELETE_DRAFT) {
      const existing = normalizeState(stateIn);
      if (!existing) return { stateOut: null, actions: [] };
      return {
        stateOut: null,
        actions: [
          {
            type: 'deleteState',
            reason: type === WIZARD_EVENT_TYPES.DELETE_DRAFT ? 'deleted' : 'cancelled',
          },
        ],
      };
    }

    throw new RangeError(`unknown wizard event type: ${type}`);
  }

  return reduce;
}

/** Default reducer backed by the module-level registered step registry. */
export const reduce = createWizardReducer();

/** Alias for the default reducer (descriptive import name). */
export const wizardReducer = reduce;

export default reduce;
