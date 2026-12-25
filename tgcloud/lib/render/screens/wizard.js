// Create-giveaway wizard screens (session S3; feature §4.1 A; spec §8.2).

import { formatDate, t } from '../../i18n/t.js';
import { toUnixSeconds } from '../../time/tz.js';
import { postUrl } from '../../giveaways/list.js';
import { fallbackAtFrom } from '../../giveaways/validate.js';
import { headingBlock } from '../banner.js';
import { allSettings, details } from '../details.js';
import { settingsTableBlocks } from './owner.js';
import { insideButtonRow, insideRows, outsideButtonRow, outsideRows, pack } from '../buttons.js';
import { keyValueTable } from '../table.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, quote, screenInput, screenSpec } from './_blocks.js';
import { postBlocks } from '../../giveaways/post.js';

function errLine(lang, errorKey) {
  return errorKey ? [paragraph(t(lang, errorKey))] : [];
}

const WIZARD_STEP_TOTAL = 8;

function stepHeading(lang, n, title) {
  return headingBlock(t(lang, 'wiz.stepLabel', { n, total: WIZARD_STEP_TOTAL, title }));
}

function timezoneStepNumber(data) {
  if (data && data.tzReturn === 'step7') return 7;
  return 5;
}

function backMenu(lang, extra = []) {
  return outsideRows([[{ label: t(lang, 'common.back'), callback: pack('wiz', 'back') }], ...extra]);
}

function channelLabel(ch) {
  if (!ch) return '';
  if (ch.username) return `@${ch.username}`;
  return ch.title || String(ch.tgChatId ?? ch.id ?? '');
}

const FIXTURE_CHANNEL = { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone', type: 'channel' };

function fixtureUser(lang) {
  return { lang, tgId: 1, tzOffsetMin: 210 };
}

function baseData(over = {}) {
  return {
    channel: FIXTURE_CHANNEL,
    requiredChannels: [FIXTURE_CHANNEL],
    post: {
      type: 'photo',
      file_id: 'AgAD-file',
      file_unique_id: 'uniq',
      text: 'Win a prize',
      entities: [{ type: 'bold', offset: 0, length: 3 }],
    },
    winnerCount: 10,
    startMode: 'now',
    scheduledAt: null,
    joinBtnText: 'Claim',
    joinBtnStyle: 'green',
    joinPhase: 'text',
    resultsPhase: 'mode',
    endCondition: 'by_time',
    endAt: 1_800_086_400,
    nowUnix: 1_800_000_000,
    resultsInChannel: 'separate_post',
    captchaOn: true,
    dailyTokenOn: true,
    friendsOnlyOn: false,
    premiumOnly: false,
    giveawayId: 1024,
    botUsername: 'staging_giveaway_bot',
    connected: [FIXTURE_CHANNEL],
    ...over,
  };
}

export function renderWizStep1(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const connected = Array.isArray(data.connected) ? data.connected : [];
  const bot = data.botUsername || 'bot';
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 1, t(lang, 'wiz.step1.title')),
    paragraph(t(lang, 'wiz.step1.prompt')),
  ];
  if (connected.length) {
    blocks.push(paragraph(t(lang, 'wiz.step1.prevChannels')));
    for (const ch of connected) {
      blocks.push(
        insideButtonRow([
          { label: channelLabel(ch), callback: pack('wiz', 'pick', ch.id || ch.tgChatId) },
        ]),
      );
    }
  }
  blocks.push(
    insideButtonRow([{ label: t(lang, 'wiz.step1.refresh'), callback: pack('wiz', 'refresh') }]),
  );
  blocks.push(
    insideButtonRow([
      { label: t(lang, 'wiz.step1.cancel'), callback: pack('wiz', 'cancel'), color: 'red' },
    ]),
  );
  const replyMarkup = outsideRows([
    [
      {
        label: t(lang, 'wiz.step1.addChannel'),
        url: `https://t.me/${bot}?startchannel&admin=post_messages+edit_messages+delete_messages`,
      },
    ],
    [
      {
        label: t(lang, 'wiz.step1.addChat'),
        url: `https://t.me/${bot}?startgroup&admin=post_messages+edit_messages+delete_messages`,
      },
    ],
  ]);
  return screenSpec('wizStep1', lang, blocks, replyMarkup);
}

export function renderWizStep2(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const list = Array.isArray(data.requiredChannels) ? data.requiredChannels : [];
  const connected = Array.isArray(data.connected) ? data.connected : [];
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 2, t(lang, 'wiz.step2.title')),
    paragraph(t(lang, 'wiz.step2.prompt')),
  ];
  for (const ch of list) {
    blocks.push(
      insideButtonRow([
        {
          label: t(lang, 'wiz.step2.remove', { name: channelLabel(ch) }),
          callback: pack('wiz', 'remove', ch.id || ch.tgChatId),
          color: 'red',
        },
      ]),
    );
  }
  const taken = new Set(list.map((ch) => String(ch.tgChatId ?? ch.id)));
  for (const ch of connected) {
    if (taken.has(String(ch.tgChatId ?? ch.id))) continue;
    blocks.push(
      insideButtonRow([
        {
          label: t(lang, 'wiz.step2.add', { name: channelLabel(ch) }),
          callback: pack('wiz', 'pick', ch.id || ch.tgChatId),
        },
      ]),
    );
  }
  blocks.push(
    insideButtonRow([
      { label: t(lang, 'wiz.step2.next'), callback: pack('wiz', 'next'), color: 'green' },
    ]),
  );
  blocks.push(
    insideButtonRow([{ label: t(lang, 'wiz.step2.noRequired'), callback: pack('wiz', 'none') }]),
  );
  return screenSpec('wizStep2', lang, blocks, backMenu(lang));
}

export function renderWizStep3(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 3, t(lang, 'wiz.step3.title')),
    paragraph(t(lang, 'wiz.step3.prompt')),
  ];
  return screenSpec('wizStep3', lang, blocks, backMenu(lang));
}

export function renderWizStep4(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 4, t(lang, 'wiz.step4.title')),
    paragraph(t(lang, 'wiz.step4.prompt')),
    insideRows([
      [
        { label: '1', callback: pack('wiz', 'winners', 1) },
        { label: '3', callback: pack('wiz', 'winners', 3) },
        { label: '5', callback: pack('wiz', 'winners', 5) },
        { label: '10', callback: pack('wiz', 'winners', 10) },
      ],
    ]),
    insideRows([
      [
        { label: '20', callback: pack('wiz', 'winners', 20) },
        { label: '30', callback: pack('wiz', 'winners', 30) },
        { label: '50', callback: pack('wiz', 'winners', 50) },
      ],
    ]),
  ];
  return screenSpec('wizStep4', lang, blocks, backMenu(lang));
}

export function renderWizStep5(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  if (data.awaitingSchedule && Number.isInteger(data.tzOffsetMin)) {
    const blocks = [
      ...errLine(lang, data.errorKey),
      headingBlock(t(lang, 'wiz.step5.scheduleTitle')),
      paragraph(t(lang, 'wiz.step5.schedulePrompt')),
      quote(t(lang, 'wiz.step5.scheduleHint')),
      insideRows([
        [
          { label: t(lang, 'wiz.step5.in1Hour'), callback: pack('wiz', 'soon', 1) },
          { label: t(lang, 'wiz.step5.in3Hours'), callback: pack('wiz', 'soon', 3) },
        ],
      ]),
      insideRows([
        [
          { label: t(lang, 'wiz.step5.tomorrow12'), callback: pack('wiz', 'tmr', '1200') },
          { label: t(lang, 'wiz.step5.tomorrow18'), callback: pack('wiz', 'tmr', '1800') },
        ],
      ]),
    ];
    return screenSpec('wizStep5', lang, blocks, backMenu(lang));
  }
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 5, t(lang, 'wiz.step5.title')),
    paragraph(data.awaitingSchedule ? t(lang, 'wiz.step5.timezoneNeeded') : t(lang, 'wiz.step5.prompt')),
    insideButtonRow([
      { label: t(lang, 'wiz.step5.rightAway'), callback: pack('wiz', 'start', 'now'), color: 'green' },
    ]),
    insideButtonRow([
      { label: t(lang, 'wiz.step5.schedule'), callback: pack('wiz', 'start', 'sched'), color: 'blue' },
    ]),
  ];
  return screenSpec('wizStep5', lang, blocks, backMenu(lang));
}

export function renderWizStep6(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  if (data.awaitingCustomJoin) {
    const blocks = [
      ...errLine(lang, data.errorKey),
      stepHeading(lang, 6, t(lang, 'wiz.step6a.title')),
      paragraph(t(lang, 'wiz.step6.customPrompt')),
    ];
    return screenSpec('wizStep6', lang, blocks, backMenu(lang), { joinPhase: 'custom' });
  }
  const color = data.joinPhase === 'color';
  if (color) {
    const blocks = [
      ...errLine(lang, data.errorKey),
      headingBlock(t(lang, 'wiz.step6b.title')),
      paragraph(t(lang, 'wiz.step6b.prompt')),
      insideButtonRow([
        { label: t(lang, 'wiz.step6.colorGreen'), callback: pack('wiz', 'color', 'green'), color: 'green' },
      ]),
      insideButtonRow([
        { label: t(lang, 'wiz.step6.colorBlue'), callback: pack('wiz', 'color', 'blue'), color: 'blue' },
      ]),
      insideButtonRow([
        { label: t(lang, 'wiz.step6.colorRed'), callback: pack('wiz', 'color', 'red'), color: 'red' },
      ]),
      insideButtonRow([
        { label: t(lang, 'wiz.step6.colorDefault'), callback: pack('wiz', 'color', 'default') },
      ]),
    ];
    return screenSpec('wizStep6', lang, blocks, backMenu(lang), { joinPhase: 'color' });
  }
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 6, t(lang, 'wiz.step6a.title')),
    paragraph(t(lang, 'wiz.step6a.prompt')),
    quote(t(lang, 'wiz.step6a.note')),
    insideRows([
      [
        { label: t(lang, 'wiz.step6.presetJoin'), callback: pack('wiz', 'join', 'Join') },
        { label: t(lang, 'wiz.step6.presetClaim'), callback: pack('wiz', 'join', 'Claim') },
      ],
    ]),
    insideRows([
      [
        { label: t(lang, 'wiz.step6.presetGimme'), callback: pack('wiz', 'join', 'Gimme') },
        { label: t(lang, 'wiz.step6.presetGetIt'), callback: pack('wiz', 'join', 'Get_it') },
      ],
    ]),
    insideRows([
      [
        { label: t(lang, 'wiz.step6.presetClaimGift'), callback: pack('wiz', 'join', 'gift') },
        { label: t(lang, 'wiz.step6.presetTakePart'), callback: pack('wiz', 'join', 'part') },
      ],
    ]),
    insideButtonRow([
      { label: t(lang, 'wiz.step6.customText'), callback: pack('wiz', 'join', 'custom') },
    ]),
  ];
  return screenSpec('wizStep6', lang, blocks, backMenu(lang), { joinPhase: 'text' });
}

function fallbackWhen(data, user, lang) {
  const tz = user && Number.isInteger(user.tzOffsetMin)
    ? user.tzOffsetMin
    : Number.isInteger(data.tzOffsetMin)
      ? data.tzOffsetMin
      : 0;
  let unix = Number.isInteger(data.fallbackAt) ? data.fallbackAt : null;
  if (unix === null && Number.isInteger(data.nowUnix)) unix = fallbackAtFrom(data.nowUnix);
  if (unix === null) return '';
  return formatDate(unix, tz, lang);
}

export function renderWizStep7(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const phase = data.resultsPhase || 'mode';
  if (phase === 'count') {
    const blocks = [
      ...errLine(lang, data.errorKey),
      headingBlock(t(lang, 'wiz.step7a.title')),
      paragraph(t(lang, 'wiz.step7a.prompt')),
      quote(t(lang, 'wiz.step7a.fallback', { when: fallbackWhen(data, user, lang) })),
      insideRows([
        [
          { label: '100', callback: pack('wiz', 'count', 100) },
          { label: '500', callback: pack('wiz', 'count', 500) },
          { label: '1000', callback: pack('wiz', 'count', 1000) },
          { label: '5000', callback: pack('wiz', 'count', 5000) },
        ],
      ]),
    ];
    return screenSpec('wizStep7', lang, blocks, backMenu(lang), { resultsPhase: phase });
  }
  if (phase === 'time') {
    const blocks = [
      ...errLine(lang, data.errorKey),
      headingBlock(t(lang, 'wiz.step7b.title')),
      paragraph(t(lang, 'wiz.step7b.prompt')),
      quote(t(lang, 'wiz.step7b.hint')),
      insideRows([
        [
          { label: t(lang, 'wiz.step7.preset1'), callback: pack('wiz', 'in', '1') },
          { label: t(lang, 'wiz.step7.preset3'), callback: pack('wiz', 'in', '3') },
          { label: t(lang, 'wiz.step7.preset7'), callback: pack('wiz', 'in', '7') },
        ],
      ]),
    ];
    return screenSpec('wizStep7', lang, blocks, backMenu(lang), { resultsPhase: phase });
  }
  if (phase === 'channel') {
    const blocks = [
      ...errLine(lang, data.errorKey),
      stepHeading(lang, 7, t(lang, 'wiz.step7c.title')),
      paragraph(t(lang, 'wiz.step7c.prompt')),
      insideRows([
        [
          {
            label: t(lang, 'wiz.step7c.separatePost'),
            callback: pack('wiz', 'ric', 'separate_post'),
            color: 'green',
          },
          { label: t(lang, 'wiz.step7c.replyToPost'), callback: pack('wiz', 'ric', 'reply_to_post') },
        ],
      ]),
      insideButtonRow([
        { label: t(lang, 'wiz.step7c.editOriginal'), callback: pack('wiz', 'ric', 'edit_original') },
      ]),
    ];
    return screenSpec('wizStep7', lang, blocks, backMenu(lang), { resultsPhase: phase });
  }
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 7, t(lang, 'wiz.step7.title')),
    paragraph(t(lang, 'wiz.step7.prompt')),
    insideButtonRow([
      { label: t(lang, 'wiz.step7.byTime'), callback: pack('wiz', 'end', 'time'), color: 'blue' },
    ]),
    insideButtonRow([
      { label: t(lang, 'wiz.step7.byCount'), callback: pack('wiz', 'end', 'count'), color: 'blue' },
    ]),
  ];
  return screenSpec('wizStep7', lang, blocks, backMenu(lang), { resultsPhase: phase });
}

export function renderWizTimezone(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, timezoneStepNumber(data), t(lang, 'wiz.tz.title')),
    paragraph(t(lang, 'wiz.tz.prompt')),
  ];
  return screenSpec('wizTimezone', lang, blocks, backMenu(lang));
}

function filterOnOff(lang, on) {
  return on ? t(lang, 'wiz.filters.on') : t(lang, 'wiz.filters.off');
}

function requiredChannelSummary(lang, data) {
  const list = Array.isArray(data.requiredChannels) ? data.requiredChannels : [];
  if (!list.length) return t(lang, 'wiz.filters.none');
  return list.map((ch) => channelLabel(ch)).join(', ');
}

function hostChannelName(data) {
  const ch = data && data.channel;
  if (ch && typeof ch.title === 'string' && ch.title) return ch.title;
  return channelLabel(ch);
}

function thresholdLabel(value) {
  return `${value}+`;
}

function renderFilterCustom(lang, data, kind) {
  const blocks = [
    ...errLine(lang, data.errorKey),
    headingBlock(t(lang, kind === 'boosts' ? 'wiz.boosts.title' : 'wiz.level.title')),
    paragraph(t(lang, kind === 'boosts' ? 'wiz.boosts.customPrompt' : 'wiz.level.customPrompt')),
  ];
  return screenSpec('wizFilters', lang, blocks, backMenu(lang), { filterPhase: kind, custom: true });
}

function renderBoostsChoice(lang, data) {
  if (data.awaitingCustomFilter) return renderFilterCustom(lang, data, 'boosts');
  const blocks = [
    ...errLine(lang, data.errorKey),
    headingBlock(t(lang, 'wiz.boosts.title')),
    paragraph(t(lang, 'wiz.boosts.prompt', { channel: hostChannelName(data) })),
    insideButtonRow([{ label: t(lang, 'wiz.boosts.notRequired'), callback: pack('wiz', 'filt', 'b0') }]),
    insideRows([
      [
        { label: thresholdLabel(1), callback: pack('wiz', 'filt', 'b1') },
        { label: thresholdLabel(2), callback: pack('wiz', 'filt', 'b2') },
        { label: thresholdLabel(3), callback: pack('wiz', 'filt', 'b3') },
      ],
    ]),
    insideRows([
      [
        { label: thresholdLabel(5), callback: pack('wiz', 'filt', 'b5') },
        { label: thresholdLabel(10), callback: pack('wiz', 'filt', 'b10') },
      ],
    ]),
    insideButtonRow([{ label: t(lang, 'wiz.filters.customAmount'), callback: pack('wiz', 'filt', 'bc') }]),
  ];
  return screenSpec('wizFilters', lang, blocks, backMenu(lang), { filterPhase: 'boosts' });
}

function renderLevelChoice(lang, data) {
  if (data.awaitingCustomFilter) return renderFilterCustom(lang, data, 'level');
  const blocks = [
    ...errLine(lang, data.errorKey),
    headingBlock(t(lang, 'wiz.level.title')),
    paragraph(t(lang, 'wiz.level.prompt')),
    quote(t(lang, 'wiz.level.note')),
    insideButtonRow([{ label: t(lang, 'wiz.level.dontCheck'), callback: pack('wiz', 'filt', 'l0') }]),
    insideRows([
      [
        { label: thresholdLabel(5), callback: pack('wiz', 'filt', 'l5') },
        { label: thresholdLabel(10), callback: pack('wiz', 'filt', 'l10') },
        { label: thresholdLabel(15), callback: pack('wiz', 'filt', 'l15') },
      ],
    ]),
    insideRows([
      [
        { label: thresholdLabel(20), callback: pack('wiz', 'filt', 'l20') },
        { label: thresholdLabel(30), callback: pack('wiz', 'filt', 'l30') },
      ],
    ]),
    insideButtonRow([{ label: t(lang, 'wiz.filters.customAmount'), callback: pack('wiz', 'filt', 'lc') }]),
  ];
  return screenSpec('wizFilters', lang, blocks, backMenu(lang), { filterPhase: 'level' });
}

export function renderWizFilters(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  if (data.filterPhase === 'boosts') return renderBoostsChoice(lang, data);
  if (data.filterPhase === 'level') return renderLevelChoice(lang, data);
  const captchaOn = data.captchaOn !== false;
  const premiumOn = Boolean(data.premiumOnly);
  const level = Number.isInteger(data.minAccountLevel) && data.minAccountLevel > 0 ? data.minAccountLevel : 0;
  const boosts = Number.isInteger(data.channelBoosts) && data.channelBoosts > 0 ? data.channelBoosts : 0;
  const blocks = [
    headingBlock(t(lang, 'wiz.review.entryFilters')),
    keyValueTable(
      [
        [t(lang, 'wiz.filters.subscription'), requiredChannelSummary(lang, data)],
        [t(lang, 'wiz.filters.humanCheck'), filterOnOff(lang, captchaOn)],
        [t(lang, 'wiz.filters.premiumOnly'), filterOnOff(lang, premiumOn)],
        [t(lang, 'wiz.filters.level'), level > 0 ? thresholdLabel(level) : t(lang, 'wiz.filters.any')],
        [t(lang, 'wiz.filters.boosts'), boosts > 0 ? thresholdLabel(boosts) : t(lang, 'wiz.filters.notNeeded')],
      ],
      { header: [t(lang, 'wiz.filters.condition'), t(lang, 'wiz.filters.now')] },
    ),
    details(t(lang, 'wiz.filters.whatChecks'), [
      paragraph(t(lang, 'wiz.filters.checkSubscription')),
      paragraph(t(lang, 'wiz.filters.checkHuman')),
      paragraph(t(lang, 'wiz.filters.checkPremium')),
      paragraph(t(lang, 'wiz.filters.checkLevel')),
      paragraph(t(lang, 'wiz.filters.checkBoosts')),
    ]),
    insideRows([
      [
        { label: t(lang, 'wiz.filters.requiredChannels'), callback: pack('wiz', 'filt', 'channels') },
        {
          label: t(lang, captchaOn ? 'wiz.filters.captchaOn' : 'wiz.filters.captchaOff'),
          callback: pack('wiz', 'filt', 'captcha'),
          color: captchaOn ? 'green' : 'red',
        },
      ],
      [
        {
          label: t(lang, premiumOn ? 'wiz.filters.premiumYes' : 'wiz.filters.premiumNo'),
          callback: pack('wiz', 'filt', 'premium'),
          color: premiumOn ? 'green' : 'red',
        },
        { label: t(lang, 'wiz.filters.accountLevel'), callback: pack('wiz', 'filt', 'level') },
      ],
    ]),
    insideButtonRow([{ label: t(lang, 'wiz.filters.boostsButton'), callback: pack('wiz', 'filt', 'boosts') }]),
  ];
  const replyMarkup = outsideRows([[{ label: t(lang, 'wiz.filters.back'), callback: pack('wiz', 'back') }]]);
  return screenSpec('wizFilters', lang, blocks, replyMarkup);
}

function ricLabel(lang, value) {
  if (value === 'reply_to_post') return t(lang, 'review.replyToPost');
  if (value === 'edit_original') return t(lang, 'review.editOriginal');
  return t(lang, 'review.separatePost');
}

function fmtWhen(value, user, lang) {
  const ts = toUnixSeconds(value);
  if (ts === null) return value == null ? '' : String(value);
  return formatDate(ts, user && Number.isInteger(user.tzOffsetMin) ? user.tzOffsetMin : 0, lang);
}

export function renderWizPostEdit(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const post = data.post || {};
  const textLen = typeof post.text === 'string' ? post.text.length : 0;
  const media =
    post.type && post.type !== 'text'
      ? t(lang, post.type === 'animation' ? 'review.gif' : `review.${post.type}`, {})
      : t(lang, 'review.textOnly');
  const mediaSafe = media.includes('{') ? t(lang, 'review.withMedia') : media;
  const blocks = [
    ...errLine(lang, data.errorKey),
    headingBlock(t(lang, 'wiz.review.postAndButton')),
    quote(t(lang, 'wiz.postEdit.note')),
    keyValueTable(
      [
        [t(lang, 'review.post'), t(lang, 'review.postOwn', { summary: t(lang, 'review.characters', { n: textLen }) })],
        [t(lang, 'review.picture'), mediaSafe],
        [t(lang, 'review.button'), `«${data.joinBtnText || ''}»`],
        [t(lang, 'review.buttonColour'), data.joinBtnStyle || 'default'],
      ],
      { header: [t(lang, 'wiz.review.postAndButton'), '\u00a0'] },
    ),
    insideButtonRow([{ label: t(lang, 'wiz.postEdit.editPost'), callback: pack('wiz', 'edit', 'body') }]),
    insideButtonRow([{ label: t(lang, 'wiz.postEdit.postButton'), callback: pack('wiz', 'edit', 'btn') }]),
  ];
  return screenSpec('wizPostEdit', lang, blocks, backMenu(lang));
}

export function renderWizReview(first, second) {
  const { user, data } = screenInput(first, second);
  if (data.postEditPhase) return renderWizPostEdit(user, data);
  const lang = user.lang;
  const id = data.giveawayId ?? 0;
  const post = data.post || {};
  const ch = channelLabel(data.channel);
  const textLen = typeof post.text === 'string' ? post.text.length : 0;
  const postSummary = t(lang, 'review.postOwn', { summary: t(lang, 'review.characters', { n: textLen }) });
  const media =
    post.type && post.type !== 'text' ? t(lang, post.type === 'animation' ? 'review.gif' : `review.${post.type}`, {}) : t(lang, 'review.textOnly');
  const mediaSafe = media.includes('{') ? t(lang, 'review.withMedia') : media;
  const start =
    data.startMode === 'sched' && data.scheduledAt
      ? fmtWhen(data.scheduledAt, user, lang)
      : t(lang, 'wiz.step5.rightAway');
  const trigger =
    data.endCondition === 'by_count'
      ? `${t(lang, 'review.byCount')} ${data.targetCount ?? ''}`
      : data.endCondition === 'by_time'
        ? t(lang, 'review.byTime')
        : '';
  const offRows = [];
  if (!data.premiumOnly) offRows.push([t(lang, 'conditions.premium'), t(lang, 'review.offLabel')]);
  const offN = offRows.length;
  const blocks = [
    ...errLine(lang, data.errorKey),
    stepHeading(lang, 8, t(lang, 'wiz.review.title', { id })),
    keyValueTable(
      [
        [t(lang, 'review.channel'), ch],
        [t(lang, 'review.post'), postSummary],
        [t(lang, 'review.picture'), mediaSafe],
        [t(lang, 'review.button'), `«${data.joinBtnText || ''}»`],
      ],
      { header: [t(lang, 'review.postHeading'), '\u00a0'] },
    ),
    keyValueTable(
      [
        [t(lang, 'review.winners'), String(data.winnerCount ?? '')],
        [t(lang, 'review.start'), start],
        [t(lang, 'review.resultsTrigger'), trigger],
        [t(lang, 'review.resultsInChannel'), ricLabel(lang, data.resultsInChannel)],
      ],
      { header: [t(lang, 'review.resultsHeading'), '\u00a0'] },
    ),
    keyValueTable(
      [
        [t(lang, 'review.subscription'), t(lang, 'review.on')],
        [t(lang, 'review.captcha'), data.captchaOn === false ? t(lang, 'review.offLabel') : t(lang, 'review.on')],
      ],
      { header: [t(lang, 'review.entryFilters'), '\u00a0'] },
    ),
    details(
      t(lang, 'wiz.review.off', { n: offN }),
      offN ? [keyValueTable(offRows)] : [paragraph(t(lang, 'review.offLabel'))],
    ),
    keyValueTable(
      [
        [
          t(lang, 'review.perFriend'),
          `${t(lang, 'review.tokenPerFriend')}, ${t(lang, 'review.tokenFriend5')}, ${t(lang, 'review.tokenFriend10')}`,
        ],
        [t(lang, 'review.dailyToken'), data.dailyTokenOn === false ? t(lang, 'review.offLabel') : t(lang, 'review.on')],
        [t(lang, 'review.friendsOnly'), data.friendsOnlyOn ? t(lang, 'review.on') : t(lang, 'review.offLabel')],
      ],
      { header: [t(lang, 'review.tokens'), '\u00a0'] },
    ),
    insideButtonRow([{ label: t(lang, 'wiz.review.seePost'), callback: pack('wiz', 'preview') }]),
    insideButtonRow([
      {
        label: t(lang, 'wiz.review.launch'),
        callback: pack('gw', 'launch', id),
        color: 'green',
      },
    ]),
    insideRows([
      [
        { label: t(lang, 'wiz.review.postAndButton'), callback: pack('wiz', 'edit', 'post') },
        { label: t(lang, 'wiz.review.entryFilters'), callback: pack('wiz', 'filters') },
      ],
    ]),
    insideRows([
      [
        { label: t(lang, 'wiz.review.time'), callback: pack('wiz', 'edit', 'time') },
        { label: t(lang, 'wiz.review.results'), callback: pack('wiz', 'edit', 'results') },
      ],
    ]),
    insideButtonRow([
      {
        label: data.dailyTokenOn === false ? t(lang, 'wiz.review.dailyTokenOff') : t(lang, 'wiz.review.dailyTokenOn'),
        callback: pack('wiz', 'toggle', 'daily'),
        color: data.dailyTokenOn === false ? 'red' : 'green',
      },
    ]),
    insideButtonRow([
      {
        label: data.friendsOnlyOn ? t(lang, 'wiz.review.friendsOnlyOn') : t(lang, 'wiz.review.friendsOnlyOff'),
        callback: pack('wiz', 'toggle', 'friends'),
        color: data.friendsOnlyOn ? 'green' : 'red',
      },
    ]),
  ];
  const replyMarkup = outsideRows([
    [
      { label: t(lang, 'wiz.review.deleteDraft'), callback: pack('wiz', 'delete'), color: 'red' },
      { label: t(lang, 'wiz.review.menu'), callback: pack('menu', 'main') },
    ],
  ]);
  return screenSpec('wizReview', lang, blocks, replyMarkup, { giveawayId: id });
}

export function renderWizLaunchConfirm(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.giveawayId ?? 0;
  const ch = channelLabel(data.channel);
  const scheduled = data.startMode === 'sched' && data.scheduledAt;
  const text = scheduled
    ? t(lang, 'launch.confirmScheduled', { id, channel: ch, time: fmtWhen(data.scheduledAt, user, lang) })
    : t(lang, 'launch.confirm', { id, channel: ch });
  const blocks = [
    paragraph(text),
    insideRows([
      [
        { label: t(lang, 'launch.yes'), callback: pack('wiz', 'confirmLaunch'), color: 'green' },
        { label: t(lang, 'launch.no'), callback: pack('wiz', 'cancelLaunch') },
      ],
    ]),
  ];
  return screenSpec('wizLaunchConfirm', lang, blocks, null, { giveawayId: id, status: 'draft' });
}

export function renderWizPreview(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const blocks = [stepHeading(lang, 8, t(lang, 'wiz.review.previewText')), ...postBlocks(data.post || {})];
  return screenSpec('wizPreview', lang, blocks, backMenu(lang));
}

export function renderWizPosted(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.giveawayId ?? 0;
  const url = data.postUrl || postUrl(data.channel, data.publishedMessageId);
  const blocks = [paragraph(t(lang, 'launch.posted', { id, channel: channelLabel(data.channel) }))];
  const replyMarkup = url ? outsideButtonRow([{ label: t(lang, 'common.openPost'), url }]) : null;
  return screenSpec('wizPosted', lang, blocks, replyMarkup, { giveawayId: id });
}

function manageStatusKey(status) {
  if (status === 'scheduled') return 'manage.statusScheduled';
  if (status === 'draft') return 'manage.statusDraft';
  if (status === 'finished') return 'manage.statusFinished';
  if (status === 'cancelled') return 'manage.statusCancelled';
  if (status === 'verifying') return 'manage.statusVerifying';
  return 'manage.statusRunning';
}

export function renderManageCard(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const id = data.giveawayId ?? data.id ?? 0;
  const status = data.status || 'running';
  const live = status === 'scheduled' || status === 'running';
  const blocks = [
    headingBlock(t(lang, 'manage.title', { id })),
    keyValueTable(
      [
        [t(lang, 'manage.status'), t(lang, manageStatusKey(status))],
        [t(lang, 'manage.channel'), channelLabel(data.channel)],
        [
          t(lang, 'manage.participants'),
          t(lang, 'manage.participantsSummary', {
            n: data.participantsCount ?? 0,
            tokens: data.tokensCount ?? 0,
          }),
        ],
        [t(lang, 'manage.winners'), String(data.winnerCount ?? '')],
        [
          t(lang, 'manage.results'),
          data.endCondition === 'by_count' ? String(data.targetCount ?? '') : fmtWhen(data.endAt, user, lang),
        ],
      ],
      { header: [t(lang, 'review.settings'), t(lang, 'review.value')] },
    ),
    allSettings(
      t(lang, 'manage.allSettings'),
      settingsTableBlocks(lang, data, Number.isInteger(user.tzOffsetMin) ? user.tzOffsetMin : 0),
    ),
  ];
  if (live) {
    blocks.push(
      insideRows([
        [
          { label: t(lang, 'manage.edit'), callback: pack('gw', 'edit', id) },
          { label: t(lang, 'manage.linkTrackers'), callback: pack('gw', 'trackers', id) },
        ],
      ]),
      insideButtonRow([{ label: t(lang, 'manage.drawNow'), callback: pack('gw', 'draw', id) }]),
      insideButtonRow([{ label: t(lang, 'manage.cancelGiveaway'), callback: pack('gw', 'cancel', id), color: 'red' }]),
    );
  } else {
    blocks.push(
      insideButtonRow([{ label: t(lang, 'manage.linkTrackers'), callback: pack('gw', 'trackers', id) }]),
    );
  }
  const url = data.postUrl || postUrl(data.channel, data.publishedMessageId);
  const outside = [];
  if (url) outside.push([{ label: t(lang, 'manage.openPost'), url }]);
  outside.push([{ label: t(lang, 'common.back'), callback: pack('gw', 'mine') }]);
  return screenSpec('manageCard', lang, blocks, outsideRows(outside), { giveawayId: id, status });
}

const FIXTURES = SCREEN_LANGS.map((lang) => ({
  name: `default-${lang}`,
  lang,
  user: fixtureUser(lang),
  data: baseData(),
}));

function reg(id, render, dataOver) {
  registerScreen({
    id,
    render,
    fixtures: SCREEN_LANGS.map((lang) => ({
      name: `default-${lang}`,
      lang,
      user: fixtureUser(lang),
      data: baseData(dataOver),
    })),
  });
}

reg('wizStep1', renderWizStep1);
reg('wizStep2', renderWizStep2);
reg('wizStep3', renderWizStep3);
reg('wizStep4', renderWizStep4);
reg('wizStep5', renderWizStep5);
reg('wizStep6', renderWizStep6);
registerScreen({
  id: 'wizStep6b',
  render: (fixture) => renderWizStep6(fixture.user, { ...baseData({ joinPhase: 'color' }), ...(fixture.data ?? {}) }),
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `color-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: baseData({ joinPhase: 'color' }),
  })),
});
reg('wizStep7', renderWizStep7);
registerScreen({
  id: 'wizStep7a',
  render: (fixture) => renderWizStep7(fixture.user, { ...baseData({ resultsPhase: 'count' }), ...(fixture.data ?? {}) }),
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `count-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: baseData({ resultsPhase: 'count' }),
  })),
});
registerScreen({
  id: 'wizStep7b',
  render: (fixture) => renderWizStep7(fixture.user, { ...baseData({ resultsPhase: 'time' }), ...(fixture.data ?? {}) }),
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `time-${lang}`,
    lang,
    user: fixtureUser(lang),
    data: baseData({ resultsPhase: 'time' }),
  })),
});
reg('wizTimezone', renderWizTimezone);
reg('wizFilters', renderWizFilters);
reg('wizPostEdit', renderWizPostEdit);
reg('wizReview', renderWizReview);
reg('wizLaunchConfirm', renderWizLaunchConfirm);
reg('wizPreview', renderWizPreview);
reg('wizPosted', renderWizPosted);
reg('manageCard', renderManageCard);

void FIXTURES;
