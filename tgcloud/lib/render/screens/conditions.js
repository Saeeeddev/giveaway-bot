// Participant conditions screen (session S5; feature §4.1 C; spec §8.6).

import { t } from '../../i18n/t.js';
import { miniAppJoinUrl } from '../../config.js';
import { headingBlock } from '../banner.js';
import { outsideRows, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, quote, screenInput, screenSpec } from './_blocks.js';
import { CONDITION_KEYS } from '../../giveaways/entry.js';
import { postUrl } from '../../giveaways/list.js';

function fixtureUser(lang) {
  return { lang, tgId: 1, accountLevel: 0 };
}

const CH_A = { id: 11, tgChatId: -10011, title: 'Alpha', username: 'alpha' };
const CH_B = { id: 22, tgChatId: -10022, title: 'Beta', username: 'beta' };

function channelTitle(ch) {
  if (!ch) return '';
  if (ch.username) return `@${ch.username}`;
  return ch.title || String(ch.tgChatId ?? ch.id ?? '');
}

function mark(met) {
  return met ? '✅' : '❌';
}

function conditionLine(lang, row, giveaway) {
  const channel = row.channel || row.title;
  let label;
  switch (row.key) {
    case CONDITION_KEYS.SUBSCRIPTION:
      label = t(lang, 'conditions.subscription', { channel: channelTitle(row.channel) || channel || '' });
      break;
    case CONDITION_KEYS.CAPTCHA:
      label = t(lang, 'conditions.captcha');
      break;
    case CONDITION_KEYS.PREMIUM:
      label = t(lang, 'conditions.premium');
      break;
    case CONDITION_KEYS.ACCOUNT_LEVEL:
      label = t(lang, 'conditions.accountLevel', {
        level: giveaway.minAccountLevel ?? 0,
        current: row.current ?? 0,
      });
      break;
    case CONDITION_KEYS.CHANNEL_BOOSTS:
      label = t(lang, 'conditions.channelBoosts', {
        channel: channelTitle(giveaway.channel),
        count: giveaway.channelBoosts ?? 0,
      });
      break;
    case CONDITION_KEYS.COUNTRIES:
      label = t(lang, 'conditions.countriesAllowed', {
        countries: Array.isArray(giveaway.countries) ? giveaway.countries.join(', ') : '',
      });
      break;
    case CONDITION_KEYS.ONE_DEVICE:
      label = `${t(lang, 'conditions.oneDevice')} — ${t(lang, 'conditions.oneDeviceNote')}`;
      break;
    case CONDITION_KEYS.FRIENDS_ONLY:
      label = t(lang, 'conditions.friendsOnly');
      break;
    default:
      label = row.detail || row.key;
  }
  return `${mark(row.met)} ${label}`;
}

export function renderConditionsScreen(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const giveaway = data.giveaway || data;
  const id = giveaway.id ?? giveaway.giveawayId ?? 0;
  const channel = giveaway.channel || data.channel || {};
  const conditions = data.conditions || [];
  const appId = data.appId ?? user.appId;
  const joinUrl = miniAppJoinUrl(appId, id);
  const blocks = [
    headingBlock(t(lang, 'conditions.title', { id, channel: channelTitle(channel) })),
    quote(t(lang, 'conditions.blockquote')),
  ];
  if (giveaway.status === 'finished' || giveaway.status === 'verifying') {
    blocks.push(paragraph(t(lang, 'conditions.giveawayEnded')));
  } else if (giveaway.status === 'cancelled') {
    blocks.push(paragraph(t(lang, 'conditions.giveawayCancelled')));
  }
  if (data.alreadyJoined) {
    blocks.push(paragraph(t(lang, 'conditions.alreadyJoined')));
  }
  for (const row of conditions) {
    blocks.push(paragraph(conditionLine(lang, row, giveaway)));
  }
  const outside = [];
  for (const row of conditions) {
    if (row.key !== CONDITION_KEYS.SUBSCRIPTION || row.met) continue;
    const ch = row.channel;
    const url =
      ch && ch.username
        ? `https://t.me/${ch.username}`
        : ch && typeof ch.inviteLink === 'string' && ch.inviteLink.length > 0
          ? ch.inviteLink
          : null;
    if (url) {
      outside.push([
        {
          label: t(lang, 'conditions.subscribe', { channel: channelTitle(ch) }),
          url,
        },
      ]);
    }
  }
  outside.push([
    {
      label: t(lang, 'conditions.join'),
      web_app: joinUrl,
      color: 'green',
      emoji: 'JOIN',
    },
  ]);
  outside.push([{ label: t(lang, 'conditions.checkAgain'), callback: pack('gw', 'check', id) }]);
  const url = data.postUrl || postUrl(channel, giveaway.publishedMessageId);
  if (url) {
    outside.push([{ label: t(lang, 'conditions.openPost'), url }]);
  }
  return screenSpec('conditions', lang, blocks, outsideRows(outside), {
    giveawayId: id,
    joinUrl,
  });
}

const FIXTURE_CONDITIONS = [
  { key: CONDITION_KEYS.SUBSCRIPTION, met: false, channel: CH_A },
  { key: CONDITION_KEYS.SUBSCRIPTION, met: true, channel: CH_B },
  { key: CONDITION_KEYS.CAPTCHA, met: false },
  { key: CONDITION_KEYS.ONE_DEVICE, met: true },
];

registerScreen({
  id: 'conditions',
  render: renderConditionsScreen,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: {
      appId: 9201387978,
      giveaway: {
        id: 2908,
        status: 'running',
        channel: { id: 1, title: 'Details MemeZone', username: 'memezone' },
        captchaOn: true,
        publishedMessageId: 9,
      },
      conditions: FIXTURE_CONDITIONS,
      postUrl: 'https://t.me/memezone/9',
    },
  })),
});
