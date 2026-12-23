// Shared queue-depth gauge helpers (q:<task> in kv). Pure: no sdk imports.

import { KEYS } from './config.js';

/**
 * Increment the q:<task> gauge when enqueuing work.
 * @param {{ incr?: Function }} kv
 * @param {string} task
 */
export async function trackEnqueue(kv, task) {
  if (!kv || typeof kv.incr !== 'function' || !task) return null;
  return kv.incr(KEYS.qKey(task), 1);
}

/**
 * Decrement the q:<task> gauge when a task run starts/completes, clamping at 0
 * via compareAndSwap when available so manual runs never push it negative.
 * @param {{ get?: Function, decr?: Function, compareAndSwap?: Function }} kv
 * @param {string} task
 */
export async function trackTaskDone(kv, task) {
  if (!kv || !task) return null;
  const key = KEYS.qKey(task);
  if (typeof kv.compareAndSwap === 'function' && typeof kv.get === 'function') {
    for (let i = 0; i < 4; i += 1) {
      const current = await kv.get(key);
      const n = Number.isInteger(current) ? current : 0;
      if (n <= 0) return 0;
      const res = await kv.compareAndSwap(key, current, n - 1);
      if (res && res.ok) return n - 1;
    }
    return null;
  }
  if (typeof kv.decr === 'function') {
    return kv.decr(key, 1);
  }
  return null;
}
