// Join vs browse routing (spec §12.1). start_param only for ?startapp= fallback.

export function parseStartParam(startParam) {
  if (typeof startParam !== 'string') return null;
  const match = /^gw_(\d+)$/.exec(startParam.trim());
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function parseGiveawayQuery(search) {
  const raw = typeof search === 'string' ? search : '';
  const qs = raw.startsWith('?') ? raw.slice(1) : raw;
  const gw = new URLSearchParams(qs).get('gw');
  if (!gw || !/^\d+$/.test(gw)) return null;
  const id = Number(gw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function normalizePath(pathname) {
  if (typeof pathname !== 'string' || pathname.length === 0) return '/';
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/**
 * @param {{ pathname?: string, search?: string, startParam?: string }} loc
 */
export function parseLaunch(loc = {}) {
  const path = normalizePath(loc.pathname);
  const fromQuery = parseGiveawayQuery(loc.search);
  const fromStart = parseStartParam(loc.startParam);
  const giveawayId = fromQuery || fromStart;
  if (path === '/browse') {
    return { page: 'browse', path: '/browse', giveawayId: fromQuery, startParamFallback: false };
  }
  return {
    page: 'join',
    path: '/',
    giveawayId,
    startParamFallback: !fromQuery && Boolean(fromStart),
  };
}

export function browsePath(giveawayId) {
  if (giveawayId == null) return '/browse';
  return `/browse?gw=${giveawayId}`;
}
