// Phase-2 / not-yet-wired destinations (Create a game, Create giveaway, My
// giveaways until S3/S4). F-01 asserts the coming-soon copy.

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { outsideButtonRow, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, screenInput, screenSpec } from './_blocks.js';

export function renderComingSoon(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const titleKey = data.titleKey ?? 'menu.createGame';
  const blocks = [
    headingBlock(t(lang, titleKey)),
    paragraph(t(lang, 'menu.comingSoon')),
  ];
  const replyMarkup = outsideButtonRow([
    { label: t(lang, 'common.menu'), callback: pack('menu', 'main'), color: 'red', emoji: 'MENU' },
  ]);
  return screenSpec('comingSoon', lang, blocks, replyMarkup, { titleKey });
}

registerScreen({
  id: 'comingSoon',
  render: renderComingSoon,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1 },
    data: { titleKey: 'menu.createGame' },
  })),
});
