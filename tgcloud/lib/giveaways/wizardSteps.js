// Declarative create-wizard steps (session S3; spec §6.3 / §8.2).
// Pure: no sdk. Async resolve happens in wizardDispatch before reduce.

import { LIMITS } from '../config.js';
import { FILTERS_STEP, TIMEZONE_STEP, createWizardReducer, defineStep } from '../fsm/wizard.js';
import { parseDateTimePhrase, parseJoinButtonText, parseWinnerCount } from '../text/parse.js';
import { tzOffsetFromClockAnswer } from '../time/tz.js';
import { fallbackAtFrom } from './validate.js';
import {
  renderManageCard,
  renderWizFilters,
  renderWizLaunchConfirm,
  renderWizPreview,
  renderWizReview,
  renderWizStep1,
  renderWizStep2,
  renderWizStep3,
  renderWizStep4,
  renderWizStep5,
  renderWizStep6,
  renderWizStep7,
  renderWizTimezone,
} from '../render/screens/wizard.js';

export const DEFAULT_WIZARD_DATA = Object.freeze({
  captchaOn: true,
  premiumOnly: false,
  minAccountLevel: 0,
  channelBoosts: 0,
  dailyTokenOn: true,
  friendsOnlyOn: false,
  joinPhase: 'text',
  resultsPhase: 'mode',
  requiredChannels: [],
  resultsInChannel: 'separate_post',
});

const JOIN_PRESET = Object.freeze({
  Join: 'Join',
  Claim: 'Claim',
  Gimme: 'Gimme',
  Get_it: 'Get it',
  gift: 'Claim the gift',
  part: 'Take part',
});

function withError(data, errorKey) {
  return { data: { errorKey }, errorKey };
}

function channelId(ch) {
  return ch && (ch.id ?? ch.tgChatId);
}

function renderBound(fn) {
  return (user, data, ctx = {}) => fn(user, { ...data, errorKey: ctx.errorKey ?? data.errorKey });
}

const step1 = defineStep({
  render: renderBound(renderWizStep1),
  onText() {
    return withError({}, 'wiz.step1.errRef');
  },
  onCallback(data, arg) {
    if (arg === 'cancel' || (arg && arg.op === 'cancel')) return { cancel: true };
    if (arg && arg.op === 'fail') {
      return withError(data, arg.errorKey || 'wiz.step1.errRef');
    }
    if (arg && arg.op === 'pick' && arg.channel) {
      return {
        data: {
          channel: arg.channel,
          requiredChannels: [arg.channel],
          errorKey: null,
        },
        next: true,
      };
    }
    return withError(data, 'wiz.step1.errRef');
  },
});

const step2 = defineStep({
  render: renderBound(renderWizStep2),
  onText() {
    return withError({}, 'wiz.step2.errRef');
  },
  onCallback(data, arg) {
    const list = Array.isArray(data.requiredChannels) ? data.requiredChannels : [];
    if (arg === 'next' || (arg && arg.op === 'next')) {
      if (data.editReturn === 'filters') return { data: { errorKey: null, editReturn: null }, back: true };
      return { data: { errorKey: null }, next: true };
    }
    if (arg === 'none' || (arg && arg.op === 'none')) {
      if (data.editReturn === 'filters') {
        return { data: { requiredChannels: [], errorKey: null, editReturn: null }, back: true };
      }
      return { data: { requiredChannels: [], errorKey: null }, next: true };
    }
    if (arg && arg.op === 'remove') {
      const id = arg.id;
      return {
        data: {
          requiredChannels: list.filter((ch) => String(channelId(ch)) !== String(id)),
          errorKey: null,
        },
      };
    }
    if (arg && arg.op === 'fail') {
      return withError(data, arg.errorKey || 'wiz.step2.errRef');
    }
    if (arg && arg.op === 'pick' && arg.channel) {
      if (list.some((ch) => ch.tgChatId === arg.channel.tgChatId)) {
        return withError(data, 'wiz.step2.duplicate');
      }
      if (list.length >= LIMITS.MAX_REQUIRED_CHANNELS) {
        return withError(data, 'wiz.step2.maxReached');
      }
      return { data: { requiredChannels: [...list, arg.channel], errorKey: null } };
    }
    return withError(data, 'wiz.step2.errRef');
  },
});

const step3 = defineStep({
  render: renderBound(renderWizStep3),
  onText() {
    return withError({}, 'wiz.step3.errEmpty');
  },
  onCallback(data, arg) {
    if (arg && arg.op === 'fail') {
      return withError(data, arg.errorKey || 'wiz.step3.errEmpty');
    }
    if (arg && arg.op === 'post' && arg.post) {
      if (data.editReturn === 'review' || data.editReturn === 'postedit') {
        return {
          data: {
            post: arg.post,
            editReturn: null,
            postEditPhase: data.editReturn === 'postedit',
            errorKey: null,
          },
          next: 'review',
        };
      }
      return { data: { post: arg.post, errorKey: null }, next: true };
    }
    return withError(data, 'wiz.step3.errEmpty');
  },
});

const step4 = defineStep({
  render: renderBound(renderWizStep4),
  onText(data, text) {
    const parsed = parseWinnerCount(text);
    if (parsed.errorKey) return withError(data, parsed.errorKey);
    return { data: { winnerCount: parsed.value, errorKey: null }, next: true };
  },
  onCallback(data, arg) {
    const n = arg && arg.op === 'winners' ? arg.n : Number(arg);
    const parsed = parseWinnerCount(String(n));
    if (parsed.errorKey) return withError(data, parsed.errorKey);
    return { data: { winnerCount: parsed.value, errorKey: null }, next: true };
  },
});

const step5 = defineStep({
  render: renderBound(renderWizStep5),
  onText(data, text) {
    if (!data.awaitingSchedule) return withError(data, 'wiz.step7.errDateFormat');
    const tz = data.tzOffsetMin;
    const parsed = parseDateTimePhrase(text, data.lang || 'en', tz, data.nowUnix);
    if (parsed.errorKey) return withError(data, parsed.errorKey);
    if (data.editReturn === 'review') {
      return {
        data: { scheduledAt: parsed.unix, startMode: 'sched', awaitingSchedule: false, editReturn: null, errorKey: null },
        next: 'review',
      };
    }
    return {
      data: { scheduledAt: parsed.unix, startMode: 'sched', awaitingSchedule: false, errorKey: null },
      next: true,
    };
  },
  onCallback(data, arg) {
    const op = arg && arg.op ? arg.op : arg;
    if (op === 'now' || (arg && arg.id === 'now')) {
      if (data.editReturn === 'review') {
        return {
          data: { startMode: 'now', scheduledAt: null, awaitingSchedule: false, editReturn: null, errorKey: null },
          next: 'review',
        };
      }
      return { data: { startMode: 'now', scheduledAt: null, awaitingSchedule: false, errorKey: null }, next: true };
    }
    if (op === 'sched' || (arg && arg.id === 'sched')) {
      if (!Number.isInteger(data.tzOffsetMin)) {
        return { data: { tzReturn: 'step5', awaitingSchedule: true }, next: TIMEZONE_STEP };
      }
      return { data: { startMode: 'sched', awaitingSchedule: true, errorKey: null } };
    }
    if ((op === 'soon' || op === 'tmr') && data.awaitingSchedule) {
      if (!Number.isInteger(data.tzOffsetMin)) {
        return { data: { tzReturn: 'step5', awaitingSchedule: true }, next: TIMEZONE_STEP };
      }
      const clock = String(arg.id || '');
      const phrase =
        op === 'soon'
          ? `in ${clock} hours`
          : `tomorrow ${clock.slice(0, 2)}:${clock.slice(2)}`;
      const parsed = parseDateTimePhrase(phrase, data.lang || 'en', data.tzOffsetMin, data.nowUnix);
      if (parsed.errorKey) return withError(data, parsed.errorKey);
      if (data.editReturn === 'review') {
        return {
          data: { scheduledAt: parsed.unix, startMode: 'sched', awaitingSchedule: false, editReturn: null, errorKey: null },
          next: 'review',
        };
      }
      return {
        data: { scheduledAt: parsed.unix, startMode: 'sched', awaitingSchedule: false, errorKey: null },
        next: true,
      };
    }
    return {};
  },
});

const step6 = defineStep({
  render: renderBound(renderWizStep6),
  onText(data, text) {
    if (data.joinPhase === 'color') return withError(data, 'wiz.step6.errJoinEmpty');
    const parsed = parseJoinButtonText(text);
    if (parsed.errorKey) return withError(data, parsed.errorKey);
    return {
      data: { joinBtnText: parsed.value, awaitingCustomJoin: false, joinPhase: 'color', errorKey: null },
    };
  },
  onCallback(data, arg) {
    const op = arg && arg.op ? arg.op : null;
    const id = arg && arg.id !== undefined ? arg.id : arg;
    if (op === 'color' || (data.joinPhase === 'color' && ['green', 'blue', 'red', 'default'].includes(id))) {
      const style = op === 'color' ? id : id;
      if (!['green', 'blue', 'red', 'default'].includes(style)) {
        return withError(data, 'wiz.step6.errJoinEmpty');
      }
      if (data.editReturn === 'postedit' || data.editReturn === 'review') {
        return {
          data: {
            joinBtnStyle: style,
            joinPhase: 'text',
            awaitingCustomJoin: false,
            postEditPhase: data.editReturn === 'postedit',
            editReturn: null,
            errorKey: null,
          },
          next: 'review',
        };
      }
      return { data: { joinBtnStyle: style, joinPhase: 'text', errorKey: null }, next: true };
    }
    if (id === 'custom' || (op === 'join' && id === 'custom')) {
      return { data: { awaitingCustomJoin: true, errorKey: null } };
    }
    if (op === 'join' || JOIN_PRESET[id]) {
      const key = op === 'join' ? id : id;
      const text = JOIN_PRESET[key];
      if (!text) return withError(data, 'wiz.step6.errJoinEmpty');
      return { data: { joinBtnText: text, awaitingCustomJoin: false, joinPhase: 'color', errorKey: null } };
    }
    return {};
  },
});

const step7 = defineStep({
  render: renderBound(renderWizStep7),
  onText(data, text) {
    if (data.resultsPhase === 'count') {
      const n = Number(String(text).trim());
      if (!Number.isSafeInteger(n) || n <= 0) return withError(data, 'errors.invalidInput');
      return {
        data: {
          endCondition: 'by_count',
          targetCount: n,
          createdAt: data.nowUnix || 0,
          fallbackAt: fallbackAtFrom(data.nowUnix || 0),
          resultsPhase: 'channel',
          errorKey: null,
        },
      };
    }
    if (data.resultsPhase === 'time') {
      if (!Number.isInteger(data.tzOffsetMin)) {
        return { data: { tzReturn: 'step7' }, next: TIMEZONE_STEP };
      }
      const parsed = parseDateTimePhrase(text, data.lang || 'en', data.tzOffsetMin, data.nowUnix);
      if (parsed.errorKey) return withError(data, parsed.errorKey);
      const start =
        data.startMode === 'sched' && Number.isInteger(data.scheduledAt) ? data.scheduledAt : data.nowUnix;
      if (Number.isInteger(start) && !(parsed.unix > start)) {
        return withError(data, 'validate.endAt');
      }
      return {
        data: { endCondition: 'by_time', endAt: parsed.unix, resultsPhase: 'channel', errorKey: null },
      };
    }
    return withError(data, 'wiz.step7.errDateFormat');
  },
  onCallback(data, arg) {
    const op = arg && arg.op ? arg.op : arg;
    const id = arg && arg.id !== undefined ? arg.id : arg;
    if (op === 'end' && id === 'count') {
      return { data: { resultsPhase: 'count', errorKey: null } };
    }
    if (op === 'end' && id === 'time') {
      if (!Number.isInteger(data.tzOffsetMin)) {
        return { data: { tzReturn: 'step7', resultsPhase: 'time' }, next: TIMEZONE_STEP };
      }
      return { data: { resultsPhase: 'time', endCondition: 'by_time', errorKey: null } };
    }
    if (op === 'count') {
      const n = Number(id);
      if (!Number.isSafeInteger(n) || n <= 0) return withError(data, 'errors.invalidInput');
      return {
        data: {
          endCondition: 'by_count',
          targetCount: n,
          createdAt: data.nowUnix || 0,
          fallbackAt: fallbackAtFrom(data.nowUnix || 0),
          resultsPhase: 'channel',
          errorKey: null,
        },
      };
    }
    if (op === 'in') {
      const days = Number(id);
      const parsed = parseDateTimePhrase(
        `in ${days} days`,
        data.lang || 'en',
        data.tzOffsetMin || 0,
        data.nowUnix,
      );
      if (parsed.errorKey) return withError(data, parsed.errorKey);
      const start =
        data.startMode === 'sched' && Number.isInteger(data.scheduledAt) ? data.scheduledAt : data.nowUnix;
      if (Number.isInteger(start) && !(parsed.unix > start)) {
        return withError(data, 'validate.endAt');
      }
      return {
        data: { endCondition: 'by_time', endAt: parsed.unix, resultsPhase: 'channel', errorKey: null },
      };
    }
    if (op === 'ric') {
      const value = id;
      if (!['separate_post', 'reply_to_post', 'edit_original'].includes(value)) {
        return withError(data, 'errors.invalidInput');
      }
      return {
        data: {
          resultsInChannel: value,
          resultsPhase: 'mode',
          editReturn: null,
          errorKey: null,
          readyReview: true,
        },
        next: 'review',
      };
    }
    return {};
  },
});

const timezone = defineStep({
  render: renderBound(renderWizTimezone),
  onText(data, text) {
    const offset = tzOffsetFromClockAnswer(text, data.nowUnix);
    if (offset === null) return withError(data, 'wiz.tz.errFormat');
    return { data: { tzOffsetMin: offset, errorKey: null }, back: true };
  },
  onCallback() {
    return { back: true };
  },
});

function parseFilterAmount(text) {
  const raw = String(text ?? '').trim().replace(/\+$/, '');
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > 100) return null;
  return value;
}

const filters = defineStep({
  render: renderBound(renderWizFilters),
  onText(data, text) {
    if (!data.awaitingCustomFilter) return {};
    const value = parseFilterAmount(text);
    if (value == null) return withError(data, 'wiz.filters.errAmount');
    if (data.filterPhase === 'boosts') {
      return {
        data: {
          channelBoosts: value,
          filterPhase: null,
          awaitingCustomFilter: false,
          errorKey: null,
        },
      };
    }
    if (data.filterPhase === 'level') {
      return {
        data: {
          minAccountLevel: value,
          filterPhase: null,
          awaitingCustomFilter: false,
          errorKey: null,
        },
      };
    }
    return {};
  },
  onCallback(data, arg) {
    const id = arg && arg.id !== undefined ? arg.id : arg;
    if (id === 'captcha') return { data: { captchaOn: data.captchaOn === false } };
    if (id === 'premium') return { data: { premiumOnly: !data.premiumOnly } };
    if (id === 'channels') return { data: { editReturn: 'filters', errorKey: null }, next: 'step2' };
    if (id === 'level') return { data: { filterPhase: 'level', awaitingCustomFilter: false, errorKey: null } };
    if (id === 'boosts') return { data: { filterPhase: 'boosts', awaitingCustomFilter: false, errorKey: null } };
    if (id === 'bc' && data.filterPhase === 'boosts') {
      return { data: { awaitingCustomFilter: true, errorKey: null } };
    }
    if (id === 'lc' && data.filterPhase === 'level') {
      return { data: { awaitingCustomFilter: true, errorKey: null } };
    }
    if (typeof id === 'string' && /^b\d+$/.test(id) && data.filterPhase === 'boosts') {
      return {
        data: {
          channelBoosts: Number(id.slice(1)),
          filterPhase: null,
          awaitingCustomFilter: false,
          errorKey: null,
        },
      };
    }
    if (typeof id === 'string' && /^l\d+$/.test(id) && data.filterPhase === 'level') {
      return {
        data: {
          minAccountLevel: Number(id.slice(1)),
          filterPhase: null,
          awaitingCustomFilter: false,
          errorKey: null,
        },
      };
    }
    return { data: { editReturn: null }, back: true };
  },
});

const review = defineStep({
  render: renderBound(renderWizReview),
  onText() {
    return {};
  },
  onCallback(data, arg) {
    const op = arg && arg.op ? arg.op : arg;
    const id = arg && arg.id !== undefined ? arg.id : null;
    if (op === 'toggle' && id === 'daily') {
      return { data: { dailyTokenOn: data.dailyTokenOn === false } };
    }
    if (op === 'toggle' && id === 'friends') {
      return { data: { friendsOnlyOn: !data.friendsOnlyOn } };
    }
    if (op === 'filters' || arg === 'filters') return { next: FILTERS_STEP };
    if (op === 'preview') return { next: 'preview' };
    if (op === 'edit' && id === 'results') {
      return { data: { resultsPhase: 'mode', editReturn: 'review', errorKey: null }, next: 'step7' };
    }
    if (op === 'edit' && id === 'time') {
      return { data: { awaitingSchedule: false, editReturn: 'review', errorKey: null }, next: 'step5' };
    }
    if (op === 'edit' && id === 'post') {
      return { data: { postEditPhase: true, errorKey: null } };
    }
    if (data.postEditPhase && op === 'edit' && id === 'body') {
      return { data: { editReturn: 'postedit', postEditPhase: true, errorKey: null }, next: 'step3' };
    }
    if (data.postEditPhase && op === 'edit' && id === 'btn') {
      return {
        data: {
          editReturn: 'postedit',
          postEditPhase: true,
          joinPhase: 'text',
          awaitingCustomJoin: false,
          errorKey: null,
        },
        next: 'step6',
      };
    }
    if (op === 'delete') return { deleteDraft: true };
    return {};
  },
});

const preview = defineStep({
  render: renderBound(renderWizPreview),
  onText() {
    return {};
  },
  onCallback() {
    return { back: true };
  },
});

export function createGiveawaySteps() {
  return {
    step1,
    step2,
    step3,
    step4,
    step5,
    step6,
    step7,
    [TIMEZONE_STEP]: timezone,
    [FILTERS_STEP]: filters,
    review,
    preview,
  };
}

export function createGiveawayReducer(options = {}) {
  return createWizardReducer({
    steps: createGiveawaySteps(),
    initialStep: 'step1',
    ...options,
  });
}

export { renderWizLaunchConfirm, renderManageCard };
