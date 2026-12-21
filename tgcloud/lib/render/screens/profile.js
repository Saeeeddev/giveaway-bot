// Profile (feature §4.3; spec §8.9).

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { outsideRows, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, quote, screenInput, screenSpec } from './_blocks.js';

export function renderProfile(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  const balance = Number.isInteger(user.starsBalance) ? user.starsBalance : 0;
  const blocks = [
    paragraph(t(lang, 'profile.breadcrumb')),
    headingBlock(t(lang, 'profile.title')),
    quote(t(lang, 'profile.summary', { balance })),
    quote(t(lang, 'profile.info')),
  ];
  const replyMarkup = outsideRows([
    [
      { label: t(lang, 'profile.stars'), callback: pack('menu', 'stars'), emoji: 'TOKENS' },
      { label: t(lang, 'profile.stats'), callback: pack('menu', 'stats') },
    ],
    [{ label: t(lang, 'common.menu'), callback: pack('menu', 'main'), color: 'red', emoji: 'MENU' }],
  ]);
  return screenSpec('profile', lang, blocks, replyMarkup, { starsBalance: balance });
}

registerScreen({
  id: 'profile',
  render: renderProfile,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1, starsBalance: 0 },
  })),
});
