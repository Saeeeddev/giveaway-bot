// Language selector (feature §4.7; spec §8.12). Immediate in-place re-render.

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { outsideRows, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, screenInput, screenSpec } from './_blocks.js';

function langLabel(lang, code) {
  const base = t(lang, `lang.${code}`);
  return code === lang ? t(lang, 'lang.itemActive', { label: base }) : base;
}

export function renderLanguageSelector(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  const blocks = [
    headingBlock(t(lang, 'lang.header')),
    paragraph(t(lang, 'lang.explanation')),
  ];
  const replyMarkup = outsideRows([
    [
      { label: langLabel(lang, 'ru'), callback: pack('lang', 'set', 'ru'), emoji: 'LANGUAGE' },
      { label: langLabel(lang, 'en'), callback: pack('lang', 'set', 'en'), emoji: 'LANGUAGE' },
    ],
    [{ label: langLabel(lang, 'fa'), callback: pack('lang', 'set', 'fa'), emoji: 'LANGUAGE' }],
    [
      {
        label: t(lang, 'lang.mainMenu'),
        callback: pack('menu', 'main'),
        color: 'red',
        emoji: 'MENU',
      },
    ],
  ]);
  return screenSpec('language', lang, blocks, replyMarkup, { active: lang });
}

registerScreen({
  id: 'language',
  render: renderLanguageSelector,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1 },
  })),
});
