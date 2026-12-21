// Commands /help (feature §4.5; spec §8.11).

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { outsideButtonRow, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, screenInput, screenSpec } from './_blocks.js';

const COMMAND_KEYS = [
  'commands.start',
  'commands.menu',
  'commands.giveaways',
  'commands.profile',
  'commands.language',
  'commands.help',
];

export function renderCommands(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  const blocks = [
    headingBlock(t(lang, 'commands.title')),
    ...COMMAND_KEYS.map((key) => paragraph(t(lang, key))),
  ];
  const replyMarkup = outsideButtonRow([
    { label: t(lang, 'common.menu'), callback: pack('menu', 'main'), color: 'red', emoji: 'MENU' },
  ]);
  return screenSpec('commands', lang, blocks, replyMarkup);
}

registerScreen({
  id: 'commands',
  render: renderCommands,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1 },
  })),
});
