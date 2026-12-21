// tgcloud/lib/security/guardsStore.js — thin injected kv/cache adapter for
// security guards (task 1.6; pattern: lib/fsm/fsmStore.js).
//
// PHASE 2 WIRING: handlers/tasks instantiate `createGuardsStore({ cache, kv })`
// with the platform `sdk/cache` and `sdk/kv` clients (or use the named
// functions directly with a client); this file imports no sdk itself so it
// stays pure-Node importable/testable. All key derivation and decision logic
// lives in guards.js; all store calls are awaited (L6) and atomic
// (`incr`/`add`/`delete`, never read-modify-write — L9, §15.2).

import { KEYS, TTL } from '../config.js';
import {
  FLOOD_LIMITS,
  broadcastLockKey,
  broadcastUserClaimKey,
  dailyClaimKey,
  drawLockKey,
  floodCheck,
  joinLockKey,
  publishClaimKey,
  referralClaimKey,
  resultsClaimKey,
  sentClaimKey,
} from './guards.js';

function assertClient(name, client, methods) {
  if (client === null || typeof client !== 'object') {
    throw new TypeError(`${name} client is required`);
  }
  for (const method of methods) {
    if (typeof client[method] !== 'function') {
      throw new TypeError(`${name} client is missing ${method}()`);
    }
  }
}

async function addClaim(client, key, ttl) {
  if (ttl === null || ttl === undefined) {
    return client.add(key, 1);
  }
  return client.add(key, 1, { ttl });
}

/** Command flood guard: atomic `cache.incr` on `flood:cmd:<tgId>` (60 s). */
export async function floodCmd(cache, tgId) {
  assertClient('cache', cache, ['incr']);
  const key = KEYS.floodCmdKey(tgId);
  const count = await cache.incr(key, 1, { ttl: TTL.floodCmdKey });
  return { ...floodCheck(count, FLOOD_LIMITS.cmd), key, kind: 'cmd' };
}

/** Callback flood guard: atomic `cache.incr` on `flood:cb:<tgId>` (10 s). */
export async function floodCb(cache, tgId) {
  assertClient('cache', cache, ['incr']);
  const key = KEYS.floodCbKey(tgId);
  const count = await cache.incr(key, 1, { ttl: TTL.floodCbKey });
  return { ...floodCheck(count, FLOOD_LIMITS.cb), key, kind: 'cb' };
}

/**
 * Atomic one-time claim (`add` only if absent). Returns true iff this caller
 * won the claim; false means someone already claimed it.
 */
export async function claim(client, key, ttl) {
  assertClient('claim', client, ['add']);
  if (typeof key !== 'string' || key.length === 0) {
    throw new TypeError('claim key must be a non-empty string');
  }
  return addClaim(client, key, ttl);
}

/**
 * Build a guards adapter bound to the injected platform cache/kv clients.
 * Keys and TTLs come from config.js + guards.js key derivations.
 *
 * @param {{ cache: { incr: Function, add: Function, delete: Function }, kv: { add: Function } }} clients
 */
export function createGuardsStore({ cache, kv } = {}) {
  assertClient('cache', cache, ['incr', 'add', 'delete']);
  assertClient('kv', kv, ['add']);

  return Object.freeze({
    flood(kind, tgId) {
      if (kind === 'cmd') return floodCmd(cache, tgId);
      if (kind === 'cb') return floodCb(cache, tgId);
      throw new RangeError(`unknown flood kind: ${String(kind)}`);
    },
    claimSent(job, id) {
      return claim(kv, sentClaimKey(job, id), TTL.sentKey);
    },
    claimPublish(giveawayId) {
      return claim(kv, publishClaimKey(giveawayId), TTL.sentKey);
    },
    claimResults(giveawayId) {
      return claim(kv, resultsClaimKey(giveawayId), TTL.sentKey);
    },
    claimBroadcastUser(jobId, userId) {
      return claim(kv, broadcastUserClaimKey(jobId, userId), TTL.sentKey);
    },
    lockDraw(giveawayId) {
      return claim(cache, drawLockKey(giveawayId), TTL.lockDrawKey);
    },
    lockJoin(giveawayId, userId) {
      return claim(cache, joinLockKey(giveawayId, userId), TTL.lockJoinKey);
    },
    releaseJoinLock(giveawayId, userId) {
      return cache.delete(joinLockKey(giveawayId, userId));
    },
    lockBroadcast(jobId) {
      // Start-only claim on kv (spec §5.4 / §10.1). Continuation chunks must
      // not call this; they refresh the key with kv.set.
      return claim(kv, broadcastLockKey(jobId), TTL.lockBroadcastKey);
    },
    claimDaily(giveawayId, userId, localDate) {
      return claim(
        kv,
        dailyClaimKey(giveawayId, userId, localDate),
        TTL.dailyKey,
      );
    },
    claimReferral(invitedTgId) {
      return claim(kv, referralClaimKey(invitedTgId), TTL.reftKey);
    },
  });
}
