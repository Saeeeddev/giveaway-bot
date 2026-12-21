// Stats screen (feature §4.3; spec §8.9).

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { outsideButtonRow, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, screenInput, screenSpec } from './_blocks.js';

export function renderStats(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const giveaways = Number.isInteger(data.giveaways) ? data.giveaways : 0;
  const wins = Number.isInteger(data.wins) ? data.wins : 0;
  const participants = Number.isInteger(data.participants) ? data.participants : 0;
  const blocks = [
    headingBlock(t(lang, 'stats.title')),
    paragraph(t(lang, 'stats.giveaways', { n: giveaways })),
    paragraph(t(lang, 'stats.wins', { n: wins })),
    paragraph(t(lang, 'stats.participants', { n: participants })),
  ];
  const replyMarkup = outsideButtonRow([
    { label: t(lang, 'common.menu'), callback: pack('menu', 'main'), color: 'red', emoji: 'MENU' },
  ]);
  return screenSpec('stats', lang, blocks, replyMarkup, { giveaways, wins, participants });
}

registerScreen({
  id: 'stats',
  render: renderStats,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1 },
    data: { giveaways: 0, wins: 0, participants: 0 },
  })),
});
