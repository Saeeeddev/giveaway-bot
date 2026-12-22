// Results screens + publish plan (session S6; spec §9.7). Pure: no sdk.

import { KEYS } from '../config.js';
import { t } from '../i18n/t.js';
import { headingBlock } from '../render/banner.js';
import { allSettings } from '../render/details.js';
import { winnersTable } from '../render/table.js';
import { SCREEN_LANGS, registerScreen } from '../render/screens/catalog.js';
import { paragraph, screenInput, screenSpec } from '../render/screens/_blocks.js';
import { settingsTableBlocks } from '../render/screens/owner.js';
import { postBlocks } from './post.js';
import { isWinnerVerified } from './verify.js';

export const RESULTS_MODES = Object.freeze({
  SEPARATE: 'separate_post',
  REPLY: 'reply_to_post',
  EDIT: 'edit_original',
});

export function resultsClaimKey(giveawayId) {
  return KEYS.sentKey('results', giveawayId);
}

function channelLabel(ch) {
  if (!ch) return '';
  if (ch.username) return `@${ch.username}`;
  return ch.title || String(ch.tgChatId ?? ch.id ?? '');
}

function mention(user) {
  if (!user) return '—';
  if (user.username) return `@${user.username}`;
  if (user.tgId) return `tg://user?id=${user.tgId}`;
  return String(user.id ?? '');
}

function keptWinners(winners) {
  return (winners || [])
    .filter((row) => isWinnerVerified(row) && !row.removedReason)
    .sort((a, b) => a.rank - b.rank);
}

function fixtureUser(lang) {
  return { lang, tgId: 1 };
}

function fixtureData(over = {}) {
  return {
    id: 4100,
    giveawayId: 4100,
    channel: { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone' },
    winnerCount: 3,
    participantsCount: 12,
    tokensCount: 12,
    endCondition: 'by_time',
    endAt: 1_800_086_400,
    joinBtnText: 'Claim',
    joinBtnStyle: 'green',
    resultsInChannel: 'separate_post',
    captchaOn: true,
    dailyTokenOn: true,
    friendsOnlyOn: false,
    premiumOnly: false,
    post: { type: 'text', text: 'Win a prize' },
    drawState: {
      phase: 'revealed',
      seed: '00112233445566778899aabbccddeeff',
      commitHash: 'a'.repeat(64),
      n: 12,
      fewerParticipants: false,
      redrawn: 0,
    },
    winners: [
      { rank: 1, userId: 1, verified: 1, user: { username: 'alice', tgId: 11 } },
      { rank: 2, userId: 2, verified: 1, user: { username: 'bob', tgId: 12 } },
    ],
    variant: 'channel',
    ...over,
  };
}

function fixturesFor(over = {}) {
  return SCREEN_LANGS.map((lang) => ({
    name: `results-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: fixtureData(over),
  }));
}

export function renderResults(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.id ?? data.giveawayId;
  const channel = channelLabel(data.channel);
  const drawState = data.drawState || {};
  const n = Number.isInteger(drawState.n) ? drawState.n : data.participantsCount || 0;
  const winners = keptWinners(data.winners);
  const variant = data.variant || 'channel';
  const tableMax = variant === 'owner' ? 1000 : 20;

  const rows = winners.map((row) => [String(row.rank), mention(row.user)]);
  const table = winnersTable(rows, {
    max: tableMax,
    moreText: (count) => t(lang, 'results.more', { n: count }),
    header: [t(lang, 'draw.rank'), t(lang, 'draw.winner')],
    striped: true,
  });

  const blocks = [
    headingBlock(t(lang, variant === 'owner' ? 'draw.ownerDm' : 'draw.resultsTitle', { id })),
    paragraph(t(lang, 'draw.resultsIntro', { id, channel })),
    paragraph(t(lang, 'draw.participants', { n })),
  ];
  if (drawState.fewerParticipants) {
    blocks.push(paragraph(t(lang, 'draw.fewerParticipants', { n })));
  }
  if (Number.isInteger(drawState.redrawn) && drawState.redrawn > 0) {
    blocks.push(paragraph(t(lang, 'draw.redrawn', { n: drawState.redrawn })));
  }
  blocks.push(table);
  blocks.push(headingBlock(t(lang, 'draw.fingerprint'), { level: 2 }));
  blocks.push(paragraph(t(lang, 'draw.commitHash', { hash: drawState.commitHash || '' })));
  blocks.push(paragraph(t(lang, 'draw.seed', { seed: drawState.seed || '' })));
  if (variant === 'channel') {
    blocks.push(paragraph(t(lang, 'draw.resultsChannelNote', { channel })));
  }
  blocks.push(allSettings(t(lang, 'manage.allSettings'), settingsTableBlocks(lang, data)));

  if (variant === 'edit' && data.postMedia) {
    const media = postBlocks({
      type: data.postMedia.type,
      file_id: data.postMedia.file_id,
      text: '',
    });
    return screenSpec('results', lang, [...media, ...blocks], null);
  }
  return screenSpec('results', lang, blocks, null);
}

export function renderWinnerDm(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.id ?? data.giveawayId;
  const channel = channelLabel(data.channel);
  return screenSpec('winnerDm', lang, [paragraph(t(lang, 'draw.winnerDm', { id, channel }))], null);
}

export function planPublishMode(giveaway) {
  const mode = giveaway && giveaway.resultsInChannel ? giveaway.resultsInChannel : RESULTS_MODES.SEPARATE;
  return {
    mode,
    replyToMessageId:
      mode === RESULTS_MODES.REPLY ? giveaway.publishedMessageId : null,
    editMessageId: mode === RESULTS_MODES.EDIT ? giveaway.publishedMessageId : null,
    includeStoredMedia: mode === RESULTS_MODES.EDIT,
  };
}

registerScreen({
  id: 'results',
  render: renderResults,
  fixtures: fixturesFor(),
});
registerScreen({
  id: 'winnerDm',
  render: renderWinnerDm,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `winnerDm-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: fixtureData(),
  })),
});
