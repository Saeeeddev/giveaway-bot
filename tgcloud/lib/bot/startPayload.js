// tgcloud/lib/bot/startPayload.js — /start deep-link parser (session S2;
// spec §6.1). Payloads are plain `ref_`, `gw_`, `addchannel`, `addgroup`
// (Bot API start param, ≤64 chars). Pure Node: no sdk.

const START_RE = /^\/start(?:@[A-Za-z0-9_]+)?(?:\s+(.+))?$/i;
const MENU_RE = /^\/menu(?:@[A-Za-z0-9_]+)?\s*$/i;
const GIVEAWAYS_RE = /^\/giveaways(?:@[A-Za-z0-9_]+)?\s*$/i;
const PROFILE_RE = /^\/profile(?:@[A-Za-z0-9_]+)?\s*$/i;
const LANGUAGE_RE = /^\/language(?:@[A-Za-z0-9_]+)?\s*$/i;
const HELP_RE = /^\/help(?:@[A-Za-z0-9_]+)?\s*$/i;
const ADMIN_RE = /^\/admin(?:@[A-Za-z0-9_]+)?\s*$/i;
const Q_RE = /^\/q(?:@[A-Za-z0-9_]+)?\s+([\s\S]+)$/i;

/**
 * @param {unknown} text
 * @returns {{ kind: string, code?: string, giveawayId?: number, raw?: string } | null}
 */
export function parseStartPayload(text) {
  if (typeof text !== 'string') return null;
  const match = START_RE.exec(text.trim());
  if (!match) return null;
  const payload = (match[1] ?? '').trim();
  if (!payload) return { kind: 'plain' };
  if (payload.startsWith('ref_')) {
    const code = payload.slice(4).trim();
    return { kind: 'ref', code, raw: payload };
  }
  if (payload.startsWith('gw_')) {
    const id = Number(payload.slice(3));
    if (!Number.isInteger(id) || id <= 0) return { kind: 'plain', raw: payload };
    return { kind: 'gw', giveawayId: id, raw: payload };
  }
  if (payload === 'addchannel' || payload === 'addgroup') {
    return { kind: payload, raw: payload };
  }
  return { kind: 'unknown', raw: payload };
}

export function isStartCommand(text) {
  return parseStartPayload(text) !== null;
}

/**
 * Route a private-chat text command to a named destination.
 * @param {unknown} text
 * @returns {{ type: string, payload?: object, harness?: string }}
 */
export function parseCommand(text) {
  if (typeof text !== 'string') return { type: 'unknown' };
  const trimmed = text.trim();
  const q = Q_RE.exec(trimmed);
  if (q) return { type: 'harness', harness: q[1] };
  const start = parseStartPayload(trimmed);
  if (start) return { type: 'start', payload: start };
  if (MENU_RE.test(trimmed)) return { type: 'menu' };
  if (GIVEAWAYS_RE.test(trimmed)) return { type: 'giveaways' };
  if (PROFILE_RE.test(trimmed)) return { type: 'profile' };
  if (LANGUAGE_RE.test(trimmed)) return { type: 'language' };
  if (HELP_RE.test(trimmed)) return { type: 'help' };
  if (ADMIN_RE.test(trimmed)) return { type: 'admin' };
  if (trimmed.startsWith('/')) return { type: 'unknown_command', raw: trimmed };
  return { type: 'text', raw: trimmed };
}
