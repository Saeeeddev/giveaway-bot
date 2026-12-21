// tgcloud/lib/callbacks/grammar.js — pack/parse for §6.2
// `<area>:<action>[:<id>[:<arg>]]`. Pure Node: wraps lib/render/buttons.js.

import { CALLBACK_AREAS, assertCallbackData, pack } from '../render/buttons.js';

export { CALLBACK_AREAS, assertCallbackData, pack };

/**
 * Parse a callback_data string. Unknown / malformed data returns
 * `{ ok: false }` so the router can no-op + answerCallbackQuery (QA grammar).
 *
 * @param {unknown} data
 * @returns {{ ok: true, area: string, action: string, id: string|null, arg: string|null } | { ok: false, error: string }}
 */
export function unpack(data) {
  if (typeof data !== 'string' || data.length === 0) {
    return { ok: false, error: 'empty' };
  }
  try {
    assertCallbackData(data);
  } catch (error) {
    return { ok: false, error: error && error.message ? error.message : 'invalid' };
  }
  const parts = data.split(':');
  return {
    ok: true,
    area: parts[0],
    action: parts[1],
    id: parts[2] ?? null,
    arg: parts[3] ?? null,
  };
}

export const parseCallbackData = unpack;
