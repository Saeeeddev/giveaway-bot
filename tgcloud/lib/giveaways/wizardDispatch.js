// Wizard session controller (session S3). Applies reducer actions to injected
// stores. Channel resolve and post intake run here (async), then reduce.

import { KEYS } from '../config.js';
import { kvBudget, WIZARD_EVENT_TYPES } from '../fsm/wizard.js';
import { resolveChannel } from '../channels/resolve.js';
import { t } from '../i18n/t.js';
import { launchEnqueuePlan, publishedPatch } from './publish.js';
import { extractPost } from './post.js';
import { fallbackAtFrom, validateCreate } from './validate.js';
import {
  DEFAULT_WIZARD_DATA,
  createGiveawayReducer,
  createGiveawaySteps,
  renderManageCard,
  renderWizLaunchConfirm,
} from './wizardSteps.js';
import { renderWizPosted, renderWizReview } from '../render/screens/wizard.js';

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

async function persistActions(tgId, result, deps) {
  for (const action of result.actions) {
    if (action.type === 'saveState' && deps.fsm) {
      const storage = action.storage || kvBudget(action.state.data);
      if (storage === 'spill' && typeof deps.saveDraft === 'function') {
        await deps.saveDraft(tgId, action.state);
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
      if (typeof deps.deleteDraft === 'function') await deps.deleteDraft(tgId);
    }
  }
  const render = result.actions.filter((a) => a.type === 'render').pop();
  return { state: result.stateOut, screen: render ? render.screen : null, actions: result.actions };
}

async function loadState(deps, tgId) {
  if (!deps.fsm) return null;
  const state = await deps.fsm.getState(tgId);
  if (!state) return null;
  if (state.data && state.data.spilled && typeof deps.loadDraft === 'function') {
    const draft = await deps.loadDraft(tgId);
    if (draft && draft.data) return { ...state, data: { ...draft.data, ...state.data, spilled: false } };
  }
  return state;
}

function renderFrom(result, fallback) {
  return result.screen || fallback;
}

export async function rerenderWizard(user, deps) {
  const existing = await loadState(deps, user.tgId);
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
  const existing = await loadState(deps, user.tgId);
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
  const applied = await persistActions(user.tgId, result, deps);
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

export async function confirmReplaceWizard(user, deps, confirmed) {
  const existing = await loadState(deps, user.tgId);
  const type = confirmed ? WIZARD_EVENT_TYPES.CONFIRM_REPLACE : WIZARD_EVENT_TYPES.CANCEL_REPLACE;
  const result = reduce(existing, {
    type,
    user,
    now: nowOf(deps),
    data: { ...DEFAULT_WIZARD_DATA, tzOffsetMin: user.tzOffsetMin, botUsername: deps.botUsername },
  });
  const applied = await persistActions(user.tgId, result, deps);
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

async function resolveInto(user, message, deps) {
  const input =
    message.forward_from_chat || message.forwardFromChat
      ? message
      : message.text;
  return resolveChannel(input, deps.api, {
    botId: deps.botId,
    userId: user.id,
    nowUnix: nowOf(deps),
  });
}

export async function handleWizardText(user, message, deps) {
  const existing = await loadState(deps, user.tgId);
  if (!existing) return null;
  const state = withClock(existing, user, deps);
  const step = state.step;

  if (step === 'step1' || step === 'step2') {
    const resolved = await resolveInto(user, message, deps);
    if (!resolved.ok) {
      const result = reduce(state, {
        type: WIZARD_EVENT_TYPES.CALLBACK,
        user,
        now: nowOf(deps),
        arg: { op: 'fail' },
      });
      const applied = await persistActions(user.tgId, result, deps);
      return { ok: true, screen: renderFrom(applied), state: applied.state };
    }
    if (typeof deps.storeChannel === 'function') {
      const saved = await deps.storeChannel(resolved.store, resolved.chat);
      resolved.channelRow = saved;
    }
    const channel = {
      id: (resolved.channelRow && resolved.channelRow.id) || resolved.chat.id,
      tgChatId: resolved.chat.id,
      title: resolved.chat.title,
      username: resolved.chat.username || null,
      type: resolved.store.channels.insert.type,
    };
    const result = reduce(state, {
      type: WIZARD_EVENT_TYPES.CALLBACK,
      user,
      now: nowOf(deps),
      arg: { op: 'pick', channel },
    });
    const applied = await persistActions(user.tgId, result, deps);
    return { ok: true, screen: renderFrom(applied), state: applied.state };
  }

  if (step === 'step3') {
    const extracted = extractPost(message);
    if (!extracted.ok) {
      const result = reduce(state, {
        type: WIZARD_EVENT_TYPES.TEXT,
        user,
        text: '',
        now: nowOf(deps),
      });
      const applied = await persistActions(user.tgId, result, deps);
      return { ok: true, screen: renderFrom(applied), state: applied.state };
    }
    const result = reduce(state, {
      type: WIZARD_EVENT_TYPES.CALLBACK,
      user,
      now: nowOf(deps),
      arg: { op: 'post', post: extracted.post },
    });
    const applied = await persistActions(user.tgId, result, deps);
    return { ok: true, screen: renderFrom(applied), state: applied.state };
  }

  const result = reduce(state, {
    type: WIZARD_EVENT_TYPES.TEXT,
    user,
    text: typeof message.text === 'string' ? message.text : '',
    now: nowOf(deps),
  });
  const applied = await persistActions(user.tgId, result, deps);
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

export async function handleWizardCallback(user, parsed, deps) {
  const { action, id, arg } = parsed;
  if (action === 'replace') return confirmReplaceWizard(user, deps, true);
  if (action === 'keep') return confirmReplaceWizard(user, deps, false);

  const existing = await loadState(deps, user.tgId);
  if (!existing && action !== 'confirmLaunch') return null;
  const state = existing ? withClock(existing, user, deps) : null;

  if (action === 'back') {
    const result = reduce(state, { type: WIZARD_EVENT_TYPES.BACK, user, now: nowOf(deps) });
    const applied = await persistActions(user.tgId, result, deps);
    return { ok: true, screen: renderFrom(applied), state: applied.state };
  }
  if (action === 'cancel') {
    const result = reduce(state, { type: WIZARD_EVENT_TYPES.CANCEL, user, now: nowOf(deps) });
    const applied = await persistActions(user.tgId, result, deps);
    return { ok: true, cancelled: true, screen: applied.screen, state: null };
  }
  if (action === 'delete') {
    const result = reduce(state, { type: WIZARD_EVENT_TYPES.DELETE_DRAFT, user, now: nowOf(deps) });
    const applied = await persistActions(user.tgId, result, deps);
    return { ok: true, deleted: true, state: null, screen: applied.screen };
  }

  if (action === 'pick' && typeof deps.getChannel === 'function') {
    const channel = await deps.getChannel(id);
    const result = reduce(state, {
      type: WIZARD_EVENT_TYPES.CALLBACK,
      user,
      now: nowOf(deps),
      arg: { op: 'pick', channel },
    });
    const applied = await persistActions(user.tgId, result, deps);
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

  const result = reduce(state, {
    type: WIZARD_EVENT_TYPES.CALLBACK,
    user,
    now: nowOf(deps),
    arg: payload,
  });
  let applied = await persistActions(user.tgId, result, deps);
  if (applied.state && applied.state.data && applied.state.data.readyReview && applied.state.step === 'review') {
    applied = await ensureDraftRow(user, applied, deps);
  }
  return { ok: true, screen: renderFrom(applied), state: applied.state };
}

async function ensureDraftRow(user, applied, deps) {
  if (!deps.saveGiveaway) return applied;
  const data = applied.state.data;
  const nowUnix = nowOf(deps);
  const createdAt = data.createdAt || nowUnix;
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
    fallbackAt: data.endCondition === 'by_count' ? fallbackAtFrom(createdAt) : null,
    resultsInChannel: data.resultsInChannel || 'separate_post',
    captchaOn: data.captchaOn !== false,
    premiumOnly: Boolean(data.premiumOnly),
    dailyTokenOn: data.dailyTokenOn !== false,
    friendsOnlyOn: Boolean(data.friendsOnlyOn),
    scheduledAt: data.startMode === 'sched' ? data.scheduledAt : null,
    createdAt,
    nowUnix,
  };
  const check = validateCreate(payload);
  if (!check.ok) return applied;
  const row = await deps.saveGiveaway(payload, data.requiredChannels || []);
  const giveawayId = row && row.id;
  const nextState = {
    ...applied.state,
    data: { ...data, giveawayId, createdAt, readyReview: false },
  };
  if (deps.fsm) await deps.fsm.saveState(user.tgId, nextState);
  return {
    ...applied,
    state: nextState,
    screen: renderWizReview(user, nextState.data),
  };
}

export async function showLaunchConfirm(user, giveawayId, deps) {
  const existing = await loadState(deps, user.tgId);
  const data = existing ? withClock(existing, user, deps).data : {};
  if (giveawayId) data.giveawayId = Number(giveawayId);
  return {
    ok: true,
    screen: renderWizLaunchConfirm(user, data),
    status: 'draft',
  };
}

async function launchFromState(user, state, deps) {
  const data = state ? state.data : {};
  const nowUnix = nowOf(deps);
  let giveaway = data.giveawayId && deps.loadGiveaway ? await deps.loadGiveaway(data.giveawayId) : null;
  if (!giveaway && deps.saveGiveaway) {
    const ensured = await ensureDraftRow(user, { state, screen: null, actions: [] }, deps);
    giveaway = { id: ensured.state.data.giveawayId, ...ensured.state.data };
  }
  if (!giveaway) return { ok: false, reason: 'no_draft' };
  const plan = launchEnqueuePlan(
    {
      scheduledAt: data.startMode === 'sched' ? data.scheduledAt : null,
    },
    nowUnix,
  );
  if (typeof deps.updateGiveaway === 'function') {
    await deps.updateGiveaway(giveaway.id, { status: plan.status, updatedAt: nowUnix, version: 1 });
  }
  if (plan.enqueuePublish && typeof deps.enqueue === 'function') {
    await deps.enqueue('publishGiveaway', { giveawayId: giveaway.id });
    if (deps.kv && typeof deps.kv.incr === 'function') {
      await deps.kv.incr(KEYS.qKey('publishGiveaway'), 1);
    }
  }
  if (plan.enqueueCount && typeof deps.enqueue === 'function') {
    await deps.enqueue('updateParticipantCount', { giveawayId: giveaway.id });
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
