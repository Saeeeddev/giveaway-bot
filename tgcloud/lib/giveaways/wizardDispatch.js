// Wizard session controller (session S3). Applies reducer actions to injected
// stores. Channel resolve and post intake run here (async), then reduce.

import { KEYS, LIMITS } from '../config.js';
import { TIMEZONE_STEP, isExpired, kvBudget, WIZARD_EVENT_TYPES } from '../fsm/wizard.js';
import { resolveChannel } from '../channels/resolve.js';
import { setTimezone } from '../users/timezone.js';
import { t } from '../i18n/t.js';
import { launchEnqueuePlan, publishedPatch } from './publish.js';
import { extractPost } from './post.js';
import { authorizeOwner } from './owner.js';
import { fallbackAtFrom, validateCreate } from './validate.js';
import { trackEnqueue } from '../queues.js';
import {
  DEFAULT_WIZARD_DATA,
  createGiveawayReducer,
  createGiveawaySteps,
  renderManageCard,
  renderWizLaunchConfirm,
} from './wizardSteps.js';
import { renderWizPosted, renderWizReview } from '../render/screens/wizard.js';
import { renderNotYourGiveaway, renderOwnerNotice } from '../render/screens/owner.js';
import { outsideButtonRow, pack } from '../render/buttons.js';

const reduce = createGiveawayReducer();

function nowOf(deps) {
  if (typeof deps.now === 'function') return deps.now();
  return Math.floor(Date.now() / 1000);
}

function withClock(state, user, deps) {
  const nowUnix = nowOf(deps);
  const data = {
    ...DEFAULT_WIZARD_DATA,
    ...(state && state.data ? state.data : {}),
    nowUnix,
    lang: user.lang,
    tzOffsetMin:
      state && state.data && Number.isInteger(state.data.tzOffsetMin)
        ? state.data.tzOffsetMin
        : user.tzOffsetMin,
    botUsername: deps.botUsername,
    connected: user.connected || (state && state.data && state.data.connected) || [],
  };
  if (!state) return { step: 'step1', data, history: [], updatedAt: nowUnix };
  return { ...state, data };
}

function draftOwnerKey(user) {
  return user && user.id != null ? user.id : user && user.tgId;
}

function exitNotice(user, key) {
  return {
    blocks: [{ type: 'paragraph', text: t(user.lang, key) }],
    replyMarkup: outsideButtonRow([{ label: t(user.lang, 'common.menu'), callback: pack('menu', 'main') }]),
    meta: { screen: 'ownerNotice', lang: user.lang },
  };
}

async function cleanupDraftGiveaway(user, state, deps) {
  const giveawayId = state && state.data && state.data.giveawayId;
  if (giveawayId && typeof deps.deleteGiveawayDraft === 'function') {
    await deps.deleteGiveawayDraft(giveawayId, user.id);
  }
}

async function persistActions(user, result, deps) {
  const tgId = user.tgId;
  const draftUserId = draftOwnerKey(user);
  for (const action of result.actions) {
    if (action.type === 'saveState' && deps.fsm) {
      const storage = action.storage || kvBudget(action.state.data);
      if (storage === 'spill' && typeof deps.saveDraft === 'function') {
        await deps.saveDraft(draftUserId, action.state);
        const pointer = {
          ...action.state,
          data: {
            spilled: true,
            giveawayId: action.state.data.giveawayId ?? null,
            channel: action.state.data.channel ?? null,
          },
        };
        await deps.fsm.saveState(tgId, pointer);
      } else {
        await deps.fsm.saveState(tgId, action.state);
      }
    }
    if (action.type === 'deleteState' && deps.fsm) {
      await deps.fsm.deleteState(tgId);
      if (typeof deps.deleteDraft === 'function') await deps.deleteDraft(draftUserId);
    }
  }
  const render = result.actions.filter((a) => a.type === 'render').pop();
  return { state: result.stateOut, screen: render ? render.screen : null, actions: result.actions };
}

async function loadState(deps, user) {
  if (!deps.fsm) return null;
  const tgId = typeof user === 'object' && user !== null ? user.tgId : user;
  const draftUserId = typeof user === 'object' && user !== null ? draftOwnerKey(user) : user;
  const state = await deps.fsm.getState(tgId);
  if (!state) return null;
  if (state.data && state.data.spilled && typeof deps.loadDraft === 'function') {
    const draft = await deps.loadDraft(draftUserId);
    if (draft && draft.data) return { ...state, data: { ...draft.data, ...state.data, spilled: false } };
  }
  return state;
}

function renderFrom(result, fallback) {
  return result.screen || fallback;
}

function stepEntryDefaults(step, data) {
  if (step === 'step2') {
    return { requiredChannels: data && data.channel ? [data.channel] : [], errorKey: null };
  }
  if (step === 'step3') return { post: null, errorKey: null };
  if (step === 'step4') return { winnerCount: null, errorKey: null };
  if (step === 'step5') {
    return { startMode: null, scheduledAt: null, awaitingSchedule: false, errorKey: null };
  }
  if (step === 'step6') {
    return {
      joinPhase: 'text',
      joinBtnText: null,
      joinBtnStyle: null,
      awaitingCustomJoin: false,
      errorKey: null,
    };
  }
  if (step === 'step7') {
    return {
      resultsPhase: 'mode',
      endCondition: null,
      targetCount: null,
      endAt: null,
      fallbackAt: null,
      resultsInChannel: 'separate_post',
      errorKey: null,
    };
  }
  return null;
}

function applyEntryDefaults(prev, result, user) {
  const next = result && result.stateOut;
  if (!next || !prev || next.step === prev.step) return result;
  const prevHist = Array.isArray(prev.history) ? prev.history.length : 0;
  const nextHist = Array.isArray(next.history) ? next.history.length : 0;
  if (nextHist <= prevHist) return result;
  if (next.data && next.data.editReturn) return result;
  const patch = stepEntryDefaults(next.step, next.data || {});
  if (!patch) return result;
  const data = { ...(next.data || {}), ...patch };
  const stateOut = { ...next, data };
  const def = createGiveawaySteps()[stateOut.step];
  const screen = def ? def.render(user, data, {}) : null;
  const actions = (result.actions || []).map((action) => {
    if (action.type === 'saveState') return { ...action, state: stateOut };
    if (action.type === 'render') return { ...action, step: stateOut.step, data, screen };
    return action;
  });
  return { stateOut, actions };
}

function phaseBackState(state, now) {
  if (!state) return null;
  const data = { ...(state.data || {}), errorKey: null };
  if (state.step === 'step5' && data.awaitingSchedule) {
    data.awaitingSchedule = false;
    return { ...state, data, updatedAt: now };
  }
  if (state.step === 'step6' && data.awaitingCustomJoin) {
    data.awaitingCustomJoin = false;
    return { ...state, data, updatedAt: now };
  }
  if (state.step === 'review' && data.postEditPhase) {
    data.postEditPhase = false;
    return { ...state, data, updatedAt: now };
  }
  if (state.step === 'step6' && data.joinPhase === 'color') {
    data.joinPhase = 'text';
    return { ...state, data, updatedAt: now };
  }
  if (state.step === 'step7' && (data.resultsPhase === 'count' || data.resultsPhase === 'time')) {
    data.resultsPhase = 'mode';
    return { ...state, data, updatedAt: now };
  }
  if (state.step === 'step7' && data.resultsPhase === 'channel') {
    data.resultsPhase = data.endCondition === 'by_count' ? 'count' : 'time';
    return { ...state, data, updatedAt: now };
  }
  if (state.step === 'filters' && data.awaitingCustomFilter) {
    data.awaitingCustomFilter = false;
    return { ...state, data, updatedAt: now };
  }
  if (state.step === 'filters' && (data.filterPhase === 'boosts' || data.filterPhase === 'level')) {
    data.filterPhase = null;
    return { ...state, data, updatedAt: now };
  }
  return null;
}

async function renderPhaseBack(user, state, deps) {
  const next = phaseBackState(state, nowOf(deps));
  if (!next) return null;
  if (deps.fsm) await deps.fsm.saveState(user.tgId, next);
  const def = createGiveawaySteps()[next.step];
  return { ok: true, screen: def.render(user, next.data, {}), state: next };
}

export async function rerenderWizard(user, deps) {
  const existing = await loadState(deps, user);
  if (!existing) return null;
  const state = withClock(existing, user, deps);
  if (typeof deps.listUserChannels === 'function') {
    state.data.connected = await deps.listUserChannels(user.id);
  }
  const def = createGiveawaySteps()[state.step];
  if (!def) return null;
  return { ok: true, screen: def.render(user, state.data, {}), state };
}

export async function startCreateWizard(user, deps) {
  const existing = await loadState(deps, user);
  const event = {
    type: WIZARD_EVENT_TYPES.START,
    user,
    now: nowOf(deps),
    data: {
      ...DEFAULT_WIZARD_DATA,
      tzOffsetMin: user.tzOffsetMin,
      botUsername: deps.botUsername,
      connected: user.connected || [],
    },
  };
  const result = reduce(existing, event);
  if (result.actions.some((a) => a.type === 'confirmReplace')) {
    const lang = user.lang;
    return {
      ok: true,
      confirmReplace: true,
      screen: {
        blocks: [{ type: 'paragraph', text: t(lang, 'common.confirm') }],
        replyMarkup: {
          inline_keyboard: [
            [
              { text: t(lang, 'common.yes'), callback_data: 'wiz:replace' },
              { text: t(lang, 'common.no'), callback_data: 'wiz:keep' },
            ],
          ],
        },
        meta: { screen: 'wizReplace', lang },
      },
    };
  }
  const applied = await persistActions(user, result, deps);
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

export async function confirmReplaceWizard(user, deps, confirmed) {
  const existing = await loadState(deps, user);
  if (confirmed && existing) {
    await cleanupDraftGiveaway(user, existing, deps);
  }
  const type = confirmed ? WIZARD_EVENT_TYPES.CONFIRM_REPLACE : WIZARD_EVENT_TYPES.CANCEL_REPLACE;
  const result = reduce(existing, {
    type,
    user,
    now: nowOf(deps),
    data: {
      ...DEFAULT_WIZARD_DATA,
      tzOffsetMin: user.tzOffsetMin,
      botUsername: deps.botUsername,
      connected: user.connected || [],
    },
  });
  const applied = await persistActions(user, result, deps);
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

async function resolveInto(user, message, deps) {
  const input =
    message.forward_from_chat || message.forwardFromChat || message.forward_origin
      ? message
      : message.text;
  return resolveChannel(input, deps.api, {
    botId: deps.botId,
    userId: user.id,
    nowUnix: nowOf(deps),
  });
}

export async function handleWizardText(user, message, deps) {
  const existing = await loadState(deps, user);
  if (!existing) return null;
  const state = withClock(existing, user, deps);
  const step = state.step;

  if (step === 'step1' || step === 'step2') {
    const resolved = await resolveInto(user, message, deps);
    if (!resolved.ok) {
      const fallback = step === 'step2' ? 'wiz.step2.errRef' : 'wiz.step1.errRef';
      const errorKey =
        resolved.errorKey === 'wiz.step1.errRef' && step === 'step2' ? fallback : resolved.errorKey || fallback;
      const result = reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'fail', errorKey },
      });
      const applied = await persistActions(user, result, deps);
      return { ok: true, screen: renderFrom(applied), state: applied.state };
    }
    const preview = {
      id: resolved.chat.id,
      tgChatId: resolved.chat.id,
      title: resolved.chat.title,
      username: resolved.chat.username || null,
      type: resolved.store.channels.insert.type,
      isBotAdmin: true,
    };
    const rejected = rejectChannelPick(state, preview);
    if (rejected) {
      const result = reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'fail', errorKey: rejected },
      });
      const applied = await persistActions(user, result, deps);
      return { ok: true, screen: renderFrom(applied), state: applied.state };
    }
    if (typeof deps.storeChannel === 'function') {
      const saved = await deps.storeChannel(resolved.store, resolved.chat);
      resolved.channelRow = saved;
    }
    const channel = {
      ...preview,
      id: (resolved.channelRow && resolved.channelRow.id) || resolved.chat.id,
    };
    const result = applyEntryDefaults(
      state,
      reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'pick', channel },
      }),
      user,
    );
    const applied = await persistActions(user, result, deps);
    return { ok: true, screen: renderFrom(applied), state: applied.state };
  }

  if (step === 'step3') {
    const extracted = extractPost(message);
    if (!extracted.ok) {
      const result = reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'fail', errorKey: extracted.errorKey || 'wiz.step3.errEmpty' },
      });
      const applied = await persistActions(user, result, deps);
      return { ok: true, screen: renderFrom(applied), state: applied.state };
    }
    const result = applyEntryDefaults(
      state,
      reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'post', post: extracted.post },
      }),
      user,
    );
    const applied = await persistActions(user, result, deps);
    return { ok: true, screen: renderFrom(applied), state: applied.state };
  }

  const result = applyEntryDefaults(
    state,
    reduce(state, {
      type: WIZARD_EVENT_TYPES.TEXT,
      user,
      text: typeof message.text === 'string' ? message.text : '',
      now: nowOf(deps),
    }),
    user,
  );
  let applied = await persistActions(user, result, deps);
  if (
    step === TIMEZONE_STEP &&
    applied.state &&
    applied.state.step !== TIMEZONE_STEP &&
    Number.isInteger(applied.state.data && applied.state.data.tzOffsetMin) &&
    typeof deps.saveUserTz === 'function' &&
    deps.kv &&
    typeof deps.kv.set === 'function'
  ) {
    await setTimezone({
      kv: deps.kv,
      saveUserTz: deps.saveUserTz,
      tgId: user.tgId,
      tzOffsetMin: applied.state.data.tzOffsetMin,
    });
  }
  applied = await maybePersistReview(user, applied, deps);
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

export async function handleWizardCallback(user, parsed, deps) {
  const { action, id, arg } = parsed;
  if (action === 'replace') return confirmReplaceWizard(user, deps, true);
  if (action === 'keep') return confirmReplaceWizard(user, deps, false);

  const existing = await loadState(deps, user);
  if (!existing) return null;
  const state = withClock(existing, user, deps);

  if (action === 'back') {
    const phased = await renderPhaseBack(user, state, deps);
    if (phased) return phased;
    const result = reduce(state, { type: WIZARD_EVENT_TYPES.BACK, user, now: nowOf(deps) });
    let applied = await persistActions(user, result, deps);
    applied = await maybePersistReview(user, applied, deps);
    return { ok: true, screen: renderFrom(applied), state: applied.state };
  }
  if (action === 'refresh') {
    if (typeof deps.listUserChannels === 'function') {
      state.data.connected = await deps.listUserChannels(user.id);
    }
    if (deps.fsm) await deps.fsm.saveState(user.tgId, state);
    const def = createGiveawaySteps()[state.step];
    if (!def) return null;
    return { ok: true, screen: def.render(user, state.data, {}), state };
  }
  if (action === 'cancel') {
    await cleanupDraftGiveaway(user, existing, deps);
    const result = reduce(state, { type: WIZARD_EVENT_TYPES.CANCEL, user, now: nowOf(deps) });
    await persistActions(user, result, deps);
    return { ok: true, cancelled: true, screen: exitNotice(user, 'wiz.cancelled'), state: null };
  }
  if (action === 'delete') {
    await cleanupDraftGiveaway(user, existing, deps);
    const result = reduce(state, { type: WIZARD_EVENT_TYPES.DELETE_DRAFT, user, now: nowOf(deps) });
    await persistActions(user, result, deps);
    return { ok: true, deleted: true, state: null, screen: exitNotice(user, 'wiz.deleted') };
  }

  if (action === 'pick' && typeof deps.getChannel === 'function') {
    if (typeof deps.isUserChannelLinked === 'function') {
      const linked = await deps.isUserChannelLinked(user.id, id);
      if (!linked) {
        const failRes = reduce(state, {
          type: WIZARD_EVENT_TYPES.CALLBACK,
          user,
          now: nowOf(deps),
          arg: { op: 'fail', errorKey: 'wiz.step1.errRef' },
        });
        const applied = await persistActions(user, failRes, deps);
        return { ok: true, screen: renderFrom(applied), state: applied.state };
      }
    }
    const channel = await deps.getChannel(id);
    if (channel && channel.isBotAdmin === false) {
      const failRes = reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'fail', errorKey: 'wiz.step1.errNotAdmin' },
      });
      const applied = await persistActions(user, failRes, deps);
      return { ok: true, screen: renderFrom(applied), state: applied.state };
    }
    const result = applyEntryDefaults(
      state,
      reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'pick', channel },
      }),
      user,
    );
    const applied = await persistActions(user, result, deps);
    return { ok: true, screen: renderFrom(applied), state: applied.state };
  }

  if (action === 'confirmLaunch') {
    return launchFromState(user, state, deps);
  }
  if (action === 'cancelLaunch') {
    return { ok: true, screen: renderWizReview(user, state.data), draft: true };
  }

  const payload = { op: action, id, n: id === null || id === undefined ? arg : Number(id) || id };
  if (action === 'winners') payload.n = Number(id);
  if (action === 'start') payload.op = id;
  if (action === 'join') payload.op = 'join';
  if (action === 'color') payload.op = 'color';
  if (action === 'end') payload.op = 'end';
  if (action === 'count') payload.op = 'count';
  if (action === 'in') payload.op = 'in';
  if (action === 'ric') payload.op = 'ric';
  if (action === 'toggle') payload.op = 'toggle';
  if (action === 'edit') payload.op = 'edit';
  if (action === 'filt') payload.op = 'filt';
  if (action === 'remove') payload.op = 'remove';
  if (action === 'none') payload.op = 'none';
  if (action === 'next') payload.op = 'next';
  if (action === 'preview') payload.op = 'preview';
  if (action === 'filters') payload.op = 'filters';

  const result = applyEntryDefaults(
    state,
    reduce(state, {
      type: WIZARD_EVENT_TYPES.CALLBACK,
      user,
      now: nowOf(deps),
      arg: payload,
    }),
    user,
  );
  let applied = await persistActions(user, result, deps);
  applied = await maybePersistReview(user, applied, deps);
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

function rejectChannelPick(state, channel) {
  if (!state || state.step !== 'step2' || !channel) return null;
  const list = Array.isArray(state.data.requiredChannels) ? state.data.requiredChannels : [];
  if (list.some((ch) => ch.tgChatId === channel.tgChatId)) return 'wiz.step2.duplicate';
  if (list.length >= LIMITS.MAX_REQUIRED_CHANNELS) return 'wiz.step2.maxReached';
  return null;
}

async function maybePersistReview(user, applied, deps) {
  if (applied.state && applied.state.step === 'review') {
    return ensureDraftRow(user, applied, deps);
  }
  return applied;
}

function draftSchedule(data) {
  let createdAt = Number.isInteger(data.createdAt) ? data.createdAt : null;
  if (createdAt == null) createdAt = data.nowUnix;
  const fallbackAt =
    data.endCondition === 'by_count'
      ? Number.isInteger(data.fallbackAt)
        ? data.fallbackAt
        : fallbackAtFrom(createdAt)
      : null;
  return { createdAt, fallbackAt };
}

async function ensureDraftRow(user, applied, deps) {
  if (!deps.saveGiveaway || !applied || !applied.state) return applied;
  const data = applied.state.data;
  const nowUnix = nowOf(deps);
  const { createdAt, fallbackAt } = draftSchedule({ ...data, nowUnix });
  const payload = {
    ownerId: user.id,
    channel: data.channel && data.channel.id,
    status: 'draft',
    postMedia: data.post
      ? {
          file_id: data.post.file_id,
          file_unique_id: data.post.file_unique_id,
          type: data.post.type,
        }
      : null,
    postText: data.post ? data.post.text : null,
    postEntities: data.post ? data.post.entities : null,
    joinBtnText: data.joinBtnText,
    joinBtnStyle: data.joinBtnStyle,
    winnerCount: data.winnerCount,
    endCondition: data.endCondition,
    endAt: data.endAt ?? null,
    targetCount: data.targetCount ?? null,
    fallbackAt,
    resultsInChannel: data.resultsInChannel || 'separate_post',
    captchaOn: data.captchaOn !== false,
    premiumOnly: Boolean(data.premiumOnly),
    minAccountLevel:
      Number.isInteger(data.minAccountLevel) && data.minAccountLevel > 0 ? data.minAccountLevel : null,
    channelBoosts: Number.isInteger(data.channelBoosts) && data.channelBoosts > 0 ? data.channelBoosts : null,
    dailyTokenOn: data.dailyTokenOn !== false,
    friendsOnlyOn: Boolean(data.friendsOnlyOn),
    scheduledAt: data.startMode === 'sched' ? data.scheduledAt : null,
    createdAt,
    nowUnix,
  };
  if (data.giveawayId) payload.id = data.giveawayId;
  const check = validateCreate({ ...payload, requiredChannels: data.requiredChannels || [] });
  if (!check.ok) {
    const errorKey = (check.errors[0] && check.errors[0].errorKey) || 'errors.generic';
    const nextState = {
      ...applied.state,
      data: { ...data, createdAt, fallbackAt, errorKey, readyReview: true },
    };
    if (deps.fsm) await deps.fsm.saveState(user.tgId, nextState);
    return {
      ...applied,
      state: nextState,
      screen: renderWizReview(user, nextState.data),
      invalid: true,
    };
  }
  const row = await deps.saveGiveaway(payload, data.requiredChannels || []);
  const giveawayId = row && row.id;
  if (!giveawayId) {
    const nextState = {
      ...applied.state,
      data: { ...data, createdAt, fallbackAt, errorKey: 'errors.generic', readyReview: true },
    };
    if (deps.fsm) await deps.fsm.saveState(user.tgId, nextState);
    return {
      ...applied,
      state: nextState,
      screen: renderWizReview(user, nextState.data),
      invalid: true,
    };
  }
  const nextState = {
    ...applied.state,
    data: { ...data, giveawayId, createdAt, fallbackAt, errorKey: null, readyReview: false },
  };
  if (deps.fsm) await deps.fsm.saveState(user.tgId, nextState);
  return {
    ...applied,
    state: nextState,
    screen: renderWizReview(user, nextState.data),
  };
}

export async function showLaunchConfirm(user, giveawayId, deps) {
  const existing = await loadState(deps, user);
  const nowUnix = nowOf(deps);
  let data = existing ? withClock(existing, user, deps).data : { ...DEFAULT_WIZARD_DATA };
  const idNum = Number(giveawayId);
  if (Number.isInteger(idNum) && idNum > 0 && typeof deps.loadGiveaway === 'function') {
    const row = await deps.loadGiveaway(idNum);
    if (!row) {
      return {
        ok: false,
        screen: renderOwnerNotice(user, { text: t(user.lang, 'errors.notFound') }),
      };
    }
    if (!authorizeOwner(row, user.id).ok) {
      return { ok: true, denied: true, screen: renderNotYourGiveaway(user) };
    }
    data = {
      ...data,
      giveawayId: idNum,
      scheduledAt: row.scheduledAt ?? data.scheduledAt ?? null,
      startMode: Number.isInteger(row.scheduledAt) ? 'sched' : data.startMode || 'now',
    };
    if (typeof deps.getChannel === 'function' && row.channel) {
      const channel = await deps.getChannel(row.channel);
      if (channel) data.channel = channel;
    }
  } else if (existing && existing.data && existing.data.giveawayId) {
    data.giveawayId = existing.data.giveawayId;
  } else {
    return {
      ok: false,
      screen: renderWizReview(user, { ...data, errorKey: data.errorKey || 'validate.input' }),
    };
  }
  if (deps.fsm) {
    const next = existing
      ? { ...existing, data: { ...existing.data, ...data }, updatedAt: nowUnix }
      : { step: 'review', data, history: [], updatedAt: nowUnix };
    await deps.fsm.saveState(user.tgId, next);
  }
  return {
    ok: true,
    screen: renderWizLaunchConfirm(user, data),
    status: 'draft',
  };
}

async function launchFromState(user, state, deps) {
  const nowUnix = nowOf(deps);
  if (state && isExpired(state, nowUnix)) {
    if (deps.fsm) await deps.fsm.deleteState(user.tgId);
    return { ok: false, reason: 'expired', screen: exitNotice(user, 'wiz.cancelled'), state: null };
  }
  let data = state ? state.data : {};
  let giveawayId = data.giveawayId;
  let giveaway =
    giveawayId && typeof deps.loadGiveaway === 'function' ? await deps.loadGiveaway(giveawayId) : null;

  if (!giveaway && state && deps.saveGiveaway) {
    const ensured = await ensureDraftRow(user, { state, screen: null, actions: [] }, deps);
    data = ensured.state && ensured.state.data ? ensured.state.data : data;
    giveawayId = data.giveawayId;
    if (!giveawayId) {
      return {
        ok: false,
        reason: 'invalid_draft',
        screen: ensured.screen || renderWizReview(user, data),
        state: ensured.state,
      };
    }
    giveaway =
      typeof deps.loadGiveaway === 'function' ? await deps.loadGiveaway(giveawayId) : { id: giveawayId, ...data };
  }

  if (!giveaway || giveaway.id == null) {
    return {
      ok: false,
      reason: 'no_draft',
      screen: state ? renderWizReview(user, { ...data, errorKey: 'errors.generic' }) : null,
      state,
    };
  }
  if (!authorizeOwner(giveaway, user.id).ok) {
    return { ok: true, denied: true, screen: renderNotYourGiveaway(user) };
  }
  if (giveaway.status !== 'draft') {
    return {
      ok: false,
      reason: 'not_draft',
      screen: renderManageCard(user, {
        ...data,
        giveawayId: giveaway.id,
        status: giveaway.status,
        participantsCount: giveaway.participantsCount || 0,
        tokensCount: giveaway.tokensCount || 0,
      }),
    };
  }

  const plan = launchEnqueuePlan({ scheduledAt: giveaway.scheduledAt }, nowUnix);
  const version = Number.isInteger(giveaway.version) ? giveaway.version : 0;
  const patch = { status: plan.status, updatedAt: nowUnix, version: version + 1 };
  if (typeof deps.updateGiveawayWhere === 'function') {
    const result = await deps.updateGiveawayWhere(patch, {
      id: giveaway.id,
      version,
      statusIn: ['draft'],
    });
    if (!result || !(Number(result.rowsAffected) > 0)) {
      return {
        ok: false,
        reason: 'conflict',
        screen: renderWizReview(user, { ...data, errorKey: 'validate.version' }),
        state,
      };
    }
  } else if (typeof deps.updateGiveaway === 'function') {
    await deps.updateGiveaway(giveaway.id, patch);
  }

  if (plan.enqueuePublish && typeof deps.enqueue === 'function') {
    await deps.enqueue('publishGiveaway', { giveawayId: giveaway.id });
    await trackEnqueue(deps.kv, 'publishGiveaway');
  }
  if (plan.enqueueCount && typeof deps.enqueue === 'function') {
    await deps.enqueue('updateParticipantCount', { giveawayId: giveaway.id });
    await trackEnqueue(deps.kv, 'updateParticipantCount');
  }
  if (deps.fsm) await deps.fsm.deleteState(user.tgId);
  const card = renderManageCard(user, {
    ...data,
    giveawayId: giveaway.id,
    status: plan.status,
    participantsCount: 0,
    tokensCount: 0,
  });
  return { ok: true, launched: true, status: plan.status, screen: card, enqueuePublish: plan.enqueuePublish };
}

export function postedNotice(user, giveaway, channel, postUrl) {
  return renderWizPosted(user, {
    giveawayId: giveaway.id,
    channel,
    postUrl,
    publishedMessageId: giveaway.publishedMessageId,
  });
}

export { publishedPatch, reduce as reduceCreateWizard };
