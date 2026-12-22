// Main Menu screen (feature §3; spec §7.2). Outside-box 7-row keyboard.

import { URLS, bannerMediaUrl, miniAppBrowseUrl } from '../../config.js';
import { t } from '../../i18n/t.js';
import { bannerBlock, headingBlock } from '../banner.js';
import { outsideRows, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { screenInput, screenSpec } from './_blocks.js';

export function renderMainMenu(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const appId = data.appId ?? user.appId ?? null;
  const media = data.bannerFileId || bannerMediaUrl(appId);
  const banner = bannerBlock(media);
  const blocks = banner ? [banner] : [headingBlock(t(lang, 'menu.title'))];
  const replyMarkup = outsideRows([
    [
      {
        label: t(lang, 'menu.createGame'),
        callback: pack('menu', 'game'),
        color: 'green',
        emoji: 'CREATE_GAME',
        disabled: true,
      },
    ],
    [
      {
        label: t(lang, 'menu.giveaways'),
        callback: pack('menu', 'giveaways'),
        emoji: 'GIVEAWAYS',
      },
    ],
    [
      {
        label: t(lang, 'menu.activeGiveaways'),
        webApp: miniAppBrowseUrl(appId),
        emoji: 'ACTIVE_GIVEAWAYS',
      },
    ],
    [
      { label: t(lang, 'menu.profile'), callback: pack('menu', 'profile'), emoji: 'PROFILE' },
      { label: t(lang, 'menu.referrals'), callback: pack('menu', 'referrals'), emoji: 'REFERRALS' },
    ],
    [
      {
        label: t(lang, 'menu.commands'),
        callback: pack('menu', 'commands'),
        emoji: 'COMMANDS',
      },
    ],
    [
      { label: t(lang, 'menu.news'), url: URLS.NEWS_CHANNEL_URL, emoji: 'NEWS' },
      { label: t(lang, 'menu.support'), url: URLS.SUPPORT_GROUP_URL, emoji: 'SUPPORT' },
    ],
    [
      {
        label: t(lang, 'menu.language'),
        callback: pack('menu', 'language'),
        emoji: 'LANGUAGE',
      },
    ],
  ], { ownerHasPremium: data.ownerHasPremium !== false });
  return screenSpec('mainMenu', lang, blocks, replyMarkup);
}

registerScreen({
  id: 'mainMenu',
  render: renderMainMenu,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1 },
  })),
});
