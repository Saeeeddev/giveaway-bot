// Stars screen (feature §4.3; spec §8.9). Phase 1 informational.

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { outsideButtonRow, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, quote, screenInput, screenSpec } from './_blocks.js';
import { getBalance } from '../../wallet/stars.js';

export function renderStars(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  const balance = getBalance(user);
  const blocks = [
    headingBlock(t(lang, 'stars.title')),
    quote(t(lang, 'stars.balance', { balance })),
    paragraph(t(lang, 'stars.info')),
    paragraph(t(lang, 'stars.withdrawUnavailable')),
    paragraph(t(lang, 'stars.noHistory')),
  ];
  const replyMarkup = outsideButtonRow([
    { label: t(lang, 'common.menu'), callback: pack('menu', 'main'), color: 'red', emoji: 'MENU' },
  ]);
  return screenSpec('stars', lang, blocks, replyMarkup, { starsBalance: balance });
}

registerScreen({
  id: 'stars',
  render: renderStars,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1, starsBalance: 0 },
  })),
});
