// tgcloud/lib/fsm/fsmStore.js — thin kv-backed adapter for wizard state
// (task 1.5; spec §6.3; spec §5.4 `fsm:<tgId>` 24 h TTL).
//
// PHASE 2 WIRING: handlers/tasks instantiate `createFsmStore(kv)` with the
// platform `sdk/kv` client and pass the returned store into the reducer
// actions; this file deliberately imports no sdk itself so it stays pure-Node
// importable/testable (the same injection pattern as lib/telegram/send.js).
//
// PHASE 3 WIRING: when `kvBudget(state.data) === 'spill'` the caller persists
// the payload in the `drafts` table (`uq_draft_user`) and stores only the
// small state/pointer under `fsm:<tgId>`/`draft:<tgId>`; this adapter writes
// the kv state value and leaves that domain flow to the Phase 3 step modules.
//
// The adapter uses config KEYS.fsmKey (`fsm:<tgId>`) and TTL.fsmKey (24 h)
// exclusively — never hand-concatenated keys or hardcoded TTLs.

import { KEYS, TTL } from '../config.js';

function requireKvClient(kvClient) {
  if (kvClient === null || typeof kvClient !== 'object') {
    throw new TypeError('fsm store expects a kv client object');
  }
  for (const method of ['get', 'set', 'delete']) {
    if (typeof kvClient[method] !== 'function') {
      throw new TypeError(`fsm store kv client is missing ${method}()`);
    }
  }
  return kvClient;
}

function requireTgId(tgId) {
  if (typeof tgId === 'number') {
    if (!Number.isFinite(tgId)) throw new TypeError('tgId must be a finite number');
    return tgId;
  }
  if (typeof tgId === 'string' && tgId.length > 0) return tgId;
  throw new TypeError('tgId must be a non-empty string or finite number');
}

function requireState(state) {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) {
    throw new TypeError('fsm state must be an object');
  }
  return state;
}

/**
 * Read wizard state for a user from kv (`fsm:<tgId>`). Returns null when absent.
 * @param {object} kvClient injected sdk/kv-shaped client (`get`/`set`/`delete`)
 * @param {string|number} tgId
 * @returns {Promise<object|null>}
 */
export async function getState(kvClient, tgId) {
  const kv = requireKvClient(kvClient);
  const key = KEYS.fsmKey(requireTgId(tgId));
  const value = await kv.get(key);
  return value === undefined ? null : value;
}

/**
 * Persist wizard state under `fsm:<tgId>` with the 24 h TTL from config.
 * @param {object} kvClient injected sdk/kv-shaped client
 * @param {string|number} tgId
 * @param {object} state
 * @returns {Promise<true>}
 */
export async function saveState(kvClient, tgId, state) {
  const kv = requireKvClient(kvClient);
  const key = KEYS.fsmKey(requireTgId(tgId));
  const value = requireState(state);
  await kv.set(key, value, { ttl: TTL.fsmKey });
  return true;
}

/**
 * Delete wizard state for a user. Returns whether a key existed.
 * @param {object} kvClient injected sdk/kv-shaped client
 * @param {string|number} tgId
 * @returns {Promise<boolean>}
 */
export async function deleteState(kvClient, tgId) {
  const kv = requireKvClient(kvClient);
  const key = KEYS.fsmKey(requireTgId(tgId));
  return Boolean(await kv.delete(key));
}

/**
 * Bind the kv adapter to one injected client (Phase 2 wiring method).
 * @param {object} kvClient injected sdk/kv-shaped client
 * @returns {{getState: Function, saveState: Function, deleteState: Function}}
 */
export function createFsmStore(kvClient) {
  const kv = requireKvClient(kvClient);
  return Object.freeze({
    getState: (tgId) => getState(kv, tgId),
    saveState: (tgId, state) => saveState(kv, tgId, state),
    deleteState: (tgId) => deleteState(kv, tgId),
  });
}

export default createFsmStore;
