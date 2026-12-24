// Telegram chat Menu-button commands. Pure: no sdk.
// Default users see only /menu. Admins also see /admin.

import { t } from '../i18n/t.js';

export function publicMenuCommands(lang) {
  return [{ command: 'menu', description: t(lang, 'common.menu') }];
}

export function adminMenuCommands(lang) {
  return [
    { command: 'menu', description: t(lang, 'common.menu') },
    { command: 'admin', description: t(lang, 'adm.title') },
  ];
}
