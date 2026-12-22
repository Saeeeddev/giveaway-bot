// Active Giveaways list + Mini App copy (session S8; spec §12, §20 D2/D3).
// Pure Node: no sdk.

import { LIMITS } from '../config.js';
import { t, dir } from '../i18n/t.js';
import { publicGiveaway } from './join.js';

export const ACTIVE_STATUSES = Object.freeze(['running', 'scheduled']);

export function sortKey(row) {
  const end = Number.isInteger(row && row.endAt) ? row.endAt : null;
  const fallback = Number.isInteger(row && row.fallbackAt) ? row.fallbackAt : null;
  return end ?? fallback ?? Number.MAX_SAFE_INTEGER;
}

export function isActiveGiveaway(row) {
  return Boolean(row && ACTIVE_STATUSES.includes(row.status));
}

export function toCard(row) {
  const gw = publicGiveaway(row) || {};
  const channel = row && typeof row.channel === 'object' ? row.channel : null;
  const title = channel && (channel.title || channel.username) ? channel.title || channel.username : '';
  return {
    id: gw.id,
    status: gw.status,
    scheduled: gw.status === 'scheduled',
    summary: gw.postText || '',
    channelTitle: title,
    participantsCount: gw.participantsCount || 0,
    winnerCount: gw.winnerCount || 1,
    endAt: gw.endAt ?? null,
    fallbackAt: gw.fallbackAt ?? null,
    sortKey: sortKey(row),
  };
}

/**
 * D2: ending-soonest, no filter, 20/page. D3: include scheduled.
 * Cursor is the last item id from the previous page.
 */
export function pageActiveGiveaways(rows, { cursor = null, pageSize = LIMITS.ACTIVE_PAGE_SIZE } = {}) {
  const size = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : LIMITS.ACTIVE_PAGE_SIZE;
  const eligible = (rows || []).filter(isActiveGiveaway);
  eligible.sort((a, b) => {
    const ka = sortKey(a);
    const kb = sortKey(b);
    if (ka !== kb) return ka - kb;
    return (a.id || 0) - (b.id || 0);
  });
  let start = 0;
  if (cursor != null && cursor !== '') {
    const idx = eligible.findIndex((row) => String(row.id) === String(cursor));
    start = idx >= 0 ? idx + 1 : 0;
  }
  const slice = eligible.slice(start, start + size);
  const last = slice[slice.length - 1];
  return {
    items: slice.map(toCard),
    nextCursor: slice.length === size && last ? last.id : null,
  };
}

export function miniappCopy(lang) {
  const resolved = lang === 'fa' || lang === 'ru' ? lang : 'en';
  return {
    lang: resolved,
    dir: dir(resolved),
    join: t(resolved, 'conditions.join'),
    back: t(resolved, 'common.back'),
    verify: t(resolved, 'ma.verify'),
    scheduled: t(resolved, 'ma.scheduled'),
    claim: t(resolved, 'ma.claim'),
    empty: t(resolved, 'ma.empty'),
    botNotAdmin: t(resolved, 'ma.botNotAdmin'),
    oneDevice: t(resolved, 'conditions.oneDevice'),
    alreadyJoined: t(resolved, 'conditions.alreadyJoined'),
    finished: t(resolved, 'errors.finished'),
    cancelled: t(resolved, 'conditions.giveawayCancelled'),
    notEligible: t(resolved, 'errors.notEligible'),
    unauthorized: t(resolved, 'errors.unauthorized'),
    captchaLocked: t(resolved, 'errors.captchaLocked'),
    dailyToken: t(resolved, 'tokens.dailyToken'),
    balance: t(resolved, 'tokens.balance', { n: '{n}' }),
    activeTitle: t(resolved, 'menu.activeGiveaways'),
  };
}

export function withMiniappCopy(payload) {
  const lang = payload && payload.lang ? payload.lang : 'en';
  return { ...payload, copy: miniappCopy(lang) };
}

export async function handleListActiveGiveaways(input, ctx, deps) {
  const from = ctx && ctx.initData && ctx.initData.user;
  if (from && typeof deps.upsertUser === 'function') {
    await deps.upsertUser(from, {
      nowUnix: typeof deps.now === 'function' ? deps.now() : Math.floor(Date.now() / 1000),
      onStart: false,
      referredBy: null,
    });
  }
  const rows = typeof deps.listActiveGiveaways === 'function' ? await deps.listActiveGiveaways() : [];
  return pageActiveGiveaways(rows, { cursor: input && input.cursor });
}

export async function handleSetLanguage(input, ctx, deps) {
  const from = ctx && ctx.initData && ctx.initData.user;
  if (!from || !Number.isFinite(from.id)) {
    const err = new Error('UNAUTHORIZED');
    err.code = 'UNAUTHORIZED';
    err.parameters = { code: 'UNAUTHORIZED' };
    throw err;
  }
  if (typeof deps.setLang !== 'function') {
    throw new TypeError('handleSetLanguage expects deps.setLang');
  }
  const lang = await deps.setLang(from.id, input && input.lang);
  return { lang };
}
