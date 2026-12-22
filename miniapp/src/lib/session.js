import { applyTaskResult, edgeState, joinUnlocked } from './gate.js';
import { parseLaunch } from './route.js';
import { toastKey } from './errors.js';

export function initialSession(loc, lang = 'en') {
  const launch = parseLaunch(loc);
  return {
    launch,
    lang,
    dir: lang === 'fa' ? 'rtl' : 'ltr',
    list: [],
    nextCursor: null,
    scroll: 0,
    detailId: launch.page === 'browse' ? launch.giveawayId : launch.giveawayId,
    payload: null,
    status: null,
    toast: null,
    joined: false,
    tokens: 0,
    inviteLink: '',
    dailyClaimed: false,
  };
}

export function reduceSession(state, action) {
  if (action.type === 'theme') return state;
  if (action.type === 'lang') {
    return { ...state, lang: action.lang, dir: action.lang === 'fa' ? 'rtl' : 'ltr' };
  }
  if (action.type === 'list') {
    const items = action.replace ? action.items : [...state.list, ...(action.items || [])];
    return { ...state, list: items, nextCursor: action.nextCursor ?? null };
  }
  if (action.type === 'scroll') return { ...state, scroll: action.scroll || 0 };
  if (action.type === 'open-detail') {
    return { ...state, detailId: action.id, payload: action.payload || state.payload, toast: null };
  }
  if (action.type === 'back') {
    return { ...state, detailId: null, payload: null, toast: null };
  }
  if (action.type === 'payload') {
    const already = action.payload && action.payload.alreadyJoined;
    const gw = action.payload && action.payload.giveaway;
    return {
      ...state,
      payload: action.payload,
      joined: Boolean(already),
      status: edgeState(gw, { alreadyJoined: already }),
      toast: null,
    };
  }
  if (action.type === 'task') {
    const tasks = applyTaskResult(state.payload && state.payload.tasks, action.result);
    return { ...state, payload: { ...state.payload, tasks } };
  }
  if (action.type === 'joined') {
    return {
      ...state,
      joined: true,
      status: 'already-joined',
      tokens: action.tokens ?? 1,
      inviteLink: action.inviteLink || state.inviteLink,
    };
  }
  if (action.type === 'status') {
    return {
      ...state,
      tokens: action.tokens ?? state.tokens,
      inviteLink: action.inviteLink || state.inviteLink,
    };
  }
  if (action.type === 'claimed') {
    return { ...state, dailyClaimed: true, tokens: state.tokens + (action.applied ? 1 : 0) };
  }
  if (action.type === 'error') {
    return { ...state, toast: toastKey(action.err) };
  }
  if (action.type === 'reload') {
    return { ...initialSession(action.loc, state.lang), scroll: state.scroll };
  }
  return state;
}

export function canJoin(state) {
  return joinUnlocked(state.payload && state.payload.tasks) && state.status === 'ok' && !state.joined;
}
