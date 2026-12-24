// Giveaways hub (spec §8.1; feature §4.1).

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { insideButtonRow, outsideButtonRow, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, quote, screenInput, screenSpec } from './_blocks.js';

export function renderGiveawaysHub(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  const blocks = [
    headingBlock(t(lang, 'hub.title'), { emoji: 'GIVEAWAYS', emojiFallback: '🎁' }),
    paragraph(t(lang, 'hub.description')),
    quote(t(lang, 'hub.blockquote')),
    insideButtonRow([
      {
        label: t(lang, 'hub.createGiveaway'),
        callback: pack('gw', 'create'),
        color: 'green',
        emoji: 'CREATE',
      },
    ]),
    insideButtonRow([
      {
        label: t(lang, 'hub.myGiveaways'),
        callback: pack('gw', 'mine'),
        color: 'blue',
        emoji: 'MY_GIVEAWAYS',
      },
    ]),
  ];
  const replyMarkup = outsideButtonRow([
    { label: t(lang, 'common.menu'), callback: pack('menu', 'main'), color: 'red', emoji: 'MENU' },
  ]);
  return screenSpec('giveawaysHub', lang, blocks, replyMarkup);
}

registerScreen({
  id: 'giveawaysHub',
  render: renderGiveawaysHub,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1 },
  })),
});
