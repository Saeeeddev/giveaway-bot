// Owner surfaces: My Giveaways, trackers, edit, confirm (session S4; §8.3–§8.5).

import { formatDate, t } from '../../i18n/t.js';
import { toUnixSeconds } from '../../time/tz.js';
import { headingBlock } from '../banner.js';
import { allSettings } from '../details.js';
import { insideButtonRow, insideRows, outsideRows, pack } from '../buttons.js';
import { keyValueTable } from '../table.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, quote, screenInput, screenSpec } from './_blocks.js';
import { giveawayListLabel, pageMyGiveaways } from '../../giveaways/list.js';

function fixtureUser(lang) {
  return { lang, tgId: 1 };
}

const FIXTURE_CHANNEL = { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone' };

function fixtureGiveaway(over = {}) {
  return {
    id: 2860,
    giveawayId: 2860,
    status: 'running',
    channel: FIXTURE_CHANNEL,
    participantsCount: 4,
    tokensCount: 8,
    winnerCount: 10,
    endCondition: 'by_time',
    endAt: 1_800_086_400,
    joinBtnText: 'Claim',
    joinBtnStyle: 'green',
    resultsInChannel: 'separate_post',
    captchaOn: true,
    dailyTokenOn: true,
    friendsOnlyOn: false,
    premiumOnly: false,
    publishedMessageId: 9,
    post: { type: 'text', text: 'Win a prize' },
    version: 1,
    ...over,
  };
}

function channelLabel(ch) {
  if (!ch) return '';
  if (ch.username) return `@${ch.username}`;
  return ch.title || String(ch.tgChatId ?? ch.id ?? '');
}

function ricLabel(lang, value) {
  if (value === 'reply_to_post') return t(lang, 'review.replyToPost');
  if (value === 'edit_original') return t(lang, 'review.editOriginal');
  return t(lang, 'review.separatePost');
}

export function settingsTableBlocks(lang, data, tzOffsetMin = 0) {
  const post = data.post || {};
  const ch = channelLabel(data.channel);
  const textLen = typeof post.text === 'string' ? post.text.length : typeof data.postText === 'string' ? data.postText.length : 0;
  const postSummary = t(lang, 'review.characters', { n: textLen });
  const mediaType = post.type || (data.postMedia && data.postMedia.type);
  const media =
    mediaType && mediaType !== 'text'
      ? t(lang, mediaType === 'animation' ? 'review.gif' : `review.${mediaType}`, {})
      : t(lang, 'review.textOnly');
  const mediaSafe = media.includes('{') ? t(lang, 'review.withMedia') : media;
  const schedTs = toUnixSeconds(data.scheduledAt);
  const start = schedTs !== null ? formatDate(schedTs, tzOffsetMin, lang) : t(lang, 'wiz.step5.rightAway');
  const trigger =
    data.endCondition === 'by_count'
      ? `${t(lang, 'review.byCount')} ${data.targetCount ?? ''}`
      : t(lang, 'review.byTime');
  const offRows = [];
  if (!data.premiumOnly) offRows.push([t(lang, 'conditions.premium'), t(lang, 'review.offLabel')]);
  const n = data.participantsCount ?? 0;
  const tokens = data.tokensCount ?? 0;
  return [
    keyValueTable(
      [
        [t(lang, 'review.channel'), ch],
        [t(lang, 'review.post'), postSummary],
        [t(lang, 'review.picture'), mediaSafe],
        [t(lang, 'review.button'), `${data.joinBtnText || ''} · ${data.joinBtnStyle || 'default'}`],
      ],
      { header: [t(lang, 'review.post'), t(lang, 'review.value')] },
    ),
    keyValueTable(
      [
        [t(lang, 'review.winners'), String(data.winnerCount ?? '')],
        [t(lang, 'review.start'), start],
        [t(lang, 'review.resultsTrigger'), trigger],
        [t(lang, 'review.resultsInChannel'), ricLabel(lang, data.resultsInChannel)],
      ],
      { header: [t(lang, 'review.results'), t(lang, 'review.value')] },
    ),
    keyValueTable(
      [
        [t(lang, 'review.subscription'), t(lang, 'review.on')],
        [t(lang, 'review.captcha'), data.captchaOn === false ? t(lang, 'review.offLabel') : t(lang, 'review.on')],
      ],
      { header: [t(lang, 'review.entryFilters'), t(lang, 'review.value')] },
    ),
    keyValueTable(
      [
        [
          t(lang, 'review.perFriend'),
          `${t(lang, 'review.tokenPerFriend')}, ${t(lang, 'review.tokenFriend5')}, ${t(lang, 'review.tokenFriend10')}`,
        ],
        [t(lang, 'review.dailyToken'), data.dailyTokenOn === false ? t(lang, 'review.offLabel') : t(lang, 'review.on')],
        [t(lang, 'review.friendsOnly'), data.friendsOnlyOn ? t(lang, 'review.on') : t(lang, 'review.offLabel')],
        [t(lang, 'manage.participants'), t(lang, 'manage.participantsSummary', { n, tokens })],
      ],
      { header: [t(lang, 'review.tokens'), t(lang, 'review.value')] },
    ),
  ];
}

export function renderMyGiveaways(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const paged = pageMyGiveaways(data.items || data.giveaways || [], data.page || 1);
  const blocks = [headingBlock(t(lang, 'mygiveaways.title'))];
  if (paged.total === 0) {
    blocks.push(paragraph(t(lang, 'mygiveaways.empty')));
  } else {
    for (const row of paged.items) {
      blocks.push(
        insideButtonRow([
          {
            label: giveawayListLabel(lang, row),
            callback: pack('gw', 'open', row.id),
          },
        ]),
      );
    }
    if (paged.hasPrev || paged.hasNext) {
      const nav = [];
      if (paged.hasPrev) {
        nav.push({ label: t(lang, 'mygiveaways.prevPage'), callback: pack('nav', 'page', paged.page - 1) });
      }
      nav.push({ label: t(lang, 'mygiveaways.page', { page: paged.page }), callback: pack('nav', 'page', paged.page) });
      if (paged.hasNext) {
        nav.push({ label: t(lang, 'mygiveaways.nextPage'), callback: pack('nav', 'page', paged.page + 1) });
      }
      blocks.push(insideRows([nav]));
    }
  }
  const replyMarkup = outsideRows([[{ label: t(lang, 'common.back'), callback: pack('menu', 'giveaways') }]]);
  return screenSpec('myGiveaways', lang, blocks, replyMarkup, { page: paged.page, total: paged.total });
}

export function renderLinkTrackers(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.giveawayId ?? data.id ?? 0;
  const stats = data.stats || { empty: true, referredCount: 0, referrerCount: 0, referrers: [] };
  const blocks = [headingBlock(t(lang, 'manage.linkTrackers'))];
  if (stats.empty) {
    blocks.push(paragraph(t(lang, 'trackers.empty')));
  } else {
    blocks.push(paragraph(t(lang, 'trackers.total', { n: stats.referredCount })));
    blocks.push(paragraph(t(lang, 'trackers.referrers', { n: stats.referrerCount })));
    const rows = (stats.referrers || []).map((r) => [r.label, t(lang, 'trackers.row', { name: r.label, n: r.count })]);
    if (rows.length) {
      blocks.push(keyValueTable(rows, { header: [t(lang, 'manage.linkTrackers'), t(lang, 'review.value')] }));
    }
  }
  const replyMarkup = outsideRows([[{ label: t(lang, 'common.back'), callback: pack('gw', 'open', id) }]]);
  return screenSpec('linkTrackers', lang, blocks, replyMarkup, { giveawayId: id });
}

export function renderEditGiveaway(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.giveawayId ?? data.id ?? 0;
  const tz = Number.isInteger(user.tzOffsetMin) ? user.tzOffsetMin : 0;
  const blocks = [
    headingBlock(t(lang, 'edit.title', { id })),
    quote(t(lang, 'edit.blockquote')),
    ...settingsTableBlocks(lang, data, tz),
    insideRows([
      [
        { label: t(lang, 'wiz.step6.presetJoin'), callback: pack('gw', 'btn', id, 'Join') },
        { label: t(lang, 'wiz.step6.presetClaim'), callback: pack('gw', 'btn', id, 'Claim') },
        { label: t(lang, 'wiz.step6.presetGimme'), callback: pack('gw', 'btn', id, 'Gimme') },
      ],
    ]),
    insideRows([
      [
        { label: t(lang, 'wiz.step6.colorGreen'), callback: pack('gw', 'style', id, 'green'), color: 'green' },
        { label: t(lang, 'wiz.step6.colorBlue'), callback: pack('gw', 'style', id, 'blue'), color: 'blue' },
        { label: t(lang, 'wiz.step6.colorRed'), callback: pack('gw', 'style', id, 'red'), color: 'red' },
      ],
    ]),
    insideRows([
      [
        { label: t(lang, 'review.separatePost'), callback: pack('gw', 'ric', id, 'separate_post') },
        { label: t(lang, 'review.replyToPost'), callback: pack('gw', 'ric', id, 'reply_to_post') },
        { label: t(lang, 'review.editOriginal'), callback: pack('gw', 'ric', id, 'edit_original') },
      ],
    ]),
    insideButtonRow([
      {
        label: t(lang, 'review.captcha'),
        callback: pack('gw', 'filt', id, 'captcha'),
        color: data.captchaOn === false ? 'red' : 'green',
      },
    ]),
    insideButtonRow([
      {
        label: data.dailyTokenOn === false ? t(lang, 'wiz.review.dailyTokenOff') : t(lang, 'wiz.review.dailyTokenOn'),
        callback: pack('gw', 'daily', id),
        color: data.dailyTokenOn === false ? 'red' : 'green',
      },
    ]),
  ];
  if (data.saved) blocks.splice(2, 0, paragraph(t(lang, 'edit.saved')));
  if (data.conflict) blocks.splice(2, 0, paragraph(t(lang, 'edit.conflict')));
  const replyMarkup = outsideRows([[{ label: t(lang, 'common.back'), callback: pack('gw', 'open', id) }]]);
  return screenSpec('editGiveaway', lang, blocks, replyMarkup, { giveawayId: id, status: data.status });
}

export function renderCancelConfirm(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.giveawayId ?? data.id ?? 0;
  const blocks = [
    paragraph(t(lang, 'manage.cancelConfirm', { id })),
    insideRows([
      [
        { label: t(lang, 'manage.cancelYes'), callback: pack('gw', 'confirmCancel', id), color: 'red' },
        { label: t(lang, 'common.back'), callback: pack('gw', 'open', id) },
      ],
    ]),
  ];
  return screenSpec('cancelConfirm', lang, blocks, null, { giveawayId: id });
}

export function renderDrawConfirm(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.giveawayId ?? data.id ?? 0;
  const blocks = [
    paragraph(t(lang, 'manage.drawConfirm', { id })),
    insideRows([
      [
        { label: t(lang, 'manage.drawYes'), callback: pack('gw', 'confirmDraw', id), color: 'green' },
        { label: t(lang, 'common.back'), callback: pack('gw', 'open', id) },
      ],
    ]),
  ];
  return screenSpec('drawConfirm', lang, blocks, null, { giveawayId: id });
}

export function renderNotYourGiveaway(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  return screenSpec(
    'notYourGiveaway',
    lang,
    [paragraph(t(lang, 'errors.notYourGiveaway'))],
    outsideRows([[{ label: t(lang, 'common.back'), callback: pack('menu', 'giveaways') }]]),
  );
}

export function renderOwnerNotice(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const text = data.text || t(lang, 'errors.generic');
  return screenSpec('ownerNotice', lang, [paragraph(text)], null);
}

function fixturesFor(over = {}) {
  return SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: fixtureGiveaway(over),
  }));
}

registerScreen({
  id: 'myGiveaways',
  render: renderMyGiveaways,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: { items: [fixtureGiveaway(), fixtureGiveaway({ id: 1, status: 'draft', participantsCount: 0 })], page: 1 },
  })),
});
registerScreen({ id: 'linkTrackers', render: renderLinkTrackers, fixtures: fixturesFor({ stats: { empty: true } }) });
registerScreen({ id: 'editGiveaway', render: renderEditGiveaway, fixtures: fixturesFor() });
registerScreen({ id: 'cancelConfirm', render: renderCancelConfirm, fixtures: fixturesFor() });
registerScreen({ id: 'drawConfirm', render: renderDrawConfirm, fixtures: fixturesFor() });
registerScreen({
  id: 'notYourGiveaway',
  render: renderNotYourGiveaway,
  fixtures: SCREEN_LANGS.map((lang) => ({ name: `default-${lang}`, lang, user: fixtureUser(lang), data: {} })),
});
registerScreen({
  id: 'ownerNotice',
  render: renderOwnerNotice,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: { text: 'ok' },
  })),
});
