// Pick a core screen for the current user (session S2).

import { renderCommands } from '../render/screens/commands.js';
import { renderComingSoon } from '../render/screens/comingSoon.js';
import { renderMyGiveaways, renderNotYourGiveaway } from '../render/screens/owner.js';
import { renderConditionsScreen } from '../render/screens/conditions.js';
import { renderGiveawaysHub } from '../render/screens/hub.js';
import { renderLanguageSelector } from '../render/screens/language.js';
import { renderMainMenu } from '../render/screens/mainMenu.js';
import { renderProfile } from '../render/screens/profile.js';
import { renderReferrals } from '../render/screens/referrals.js';
import { renderStars } from '../render/screens/stars.js';
import { renderStats } from '../render/screens/stats.js';
import { t } from '../i18n/t.js';

export function mainMenu(user, deps) {
  return renderMainMenu(user, {
    appId: deps.appId,
    bannerFileId: deps.bannerFileId,
    ownerHasPremium: deps.ownerHasPremium !== false,
  });
}

export function giveawaysHub(user) {
  return renderGiveawaysHub(user);
}

export function profile(user) {
  return renderProfile(user);
}

export function stars(user) {
  return renderStars(user);
}

export function stats(user, data) {
  return renderStats(user, data);
}

export function referrals(user, data) {
  return renderReferrals(user, data);
}

export function commands(user) {
  return renderCommands(user);
}

export function language(user) {
  return renderLanguageSelector(user);
}

export function comingSoon(user, titleKey) {
  return renderComingSoon(user, { titleKey });
}

export function myGiveaways(user, data) {
  return renderMyGiveaways(user, data);
}

export function notYourGiveaway(user) {
  return renderNotYourGiveaway(user);
}

export function conditions(user, data) {
  return renderConditionsScreen(user, data);
}

export function genericError(user) {
  return {
    blocks: [{ type: 'paragraph', text: t(user.lang, 'errors.generic') }],
    replyMarkup: null,
    meta: { screen: 'error', lang: user.lang },
  };
}

export function floodNotice(user) {
  return {
    blocks: [{ type: 'paragraph', text: t(user.lang, 'errors.slowDown') }],
    replyMarkup: null,
    meta: { screen: 'flood', lang: user.lang },
  };
}

export function unknownCommand(user) {
  return {
    blocks: [{ type: 'paragraph', text: t(user.lang, 'errors.invalidInput') }],
    replyMarkup: null,
    meta: { screen: 'unknown', lang: user.lang },
  };
}
