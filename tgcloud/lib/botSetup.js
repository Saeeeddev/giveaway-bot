// One-time BotFather wiring (session S8; spec §2.2 / §2.3).
// Invoked via `npx tgcloud run lib/botSetup`.

import { api } from 'sdk/api';
import { t } from './i18n/t.js';
import { miniAppBrowseUrl } from './config.js';

export default async function botSetup(input = {}) {
  let appId = input.appId ?? null;
  try {
    const me = await api.getMe();
    if (appId == null && me && me.id) appId = me.id;
  } catch {
    // run without live API still records the intended URL
  }
  const url = miniAppBrowseUrl(appId);
  const menu = {
    type: 'web_app',
    text: t('en', 'menu.activeGiveaways'),
    web_app: { url },
  };
  if (typeof api.setChatMenuButton === 'function') {
    await api.setChatMenuButton({ menu_button: menu });
  }
  return { ok: true, menu_button: menu, url };
}
