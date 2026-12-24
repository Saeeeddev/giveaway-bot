// One-time BotFather wiring. `npx tgcloud run tasks/botSetup`

import { api, kv } from 'sdk';
import db from 'sdk/db';
import { SUPER_ADMIN_TG_IDS, miniAppBrowseUrl, miniAppOrigin, BANNER } from '../lib/config.js';
import { adminMenuCommands, publicMenuCommands } from '../lib/bot/commands.js';
import { admins } from '../schema.js';

export default async function botSetup(input = {}) {
  const me = await api.getMe();
  const appId = input.appId ?? (me && me.id);
  await kv.set('bot:me', { id: appId, username: me && me.username }, { ttl: 7 * 24 * 60 * 60 });

  for (const lang of ['en', 'ru', 'fa']) {
    await api.setMyCommands({ commands: publicMenuCommands(lang), language_code: lang });
  }
  await api.setMyCommands({ commands: publicMenuCommands('en') });
  await api.setChatMenuButton({ menu_button: { type: 'commands' } });

  const adminIds = new Set(SUPER_ADMIN_TG_IDS.map((id) => Number(id)));
  const rows = (await db.select().from(admins).all()) ?? [];
  for (const row of rows) {
    if (row && Number.isFinite(Number(row.tgId))) adminIds.add(Number(row.tgId));
  }
  for (const chatId of adminIds) {
    await api.setMyCommands({
      commands: adminMenuCommands('en'),
      scope: { type: 'chat', chat_id: chatId },
    });
  }

  const bannerUrl = `${miniAppOrigin(appId)}/${BANNER.PATH}`;
  let bannerFileId = await kv.get('banner:file_id');
  if (typeof bannerFileId !== 'string' || !bannerFileId) {
    const chatId = SUPER_ADMIN_TG_IDS[0];
    try {
      const sent = await api.sendPhoto({
        chat_id: chatId,
        photo: bannerUrl,
        disable_notification: true,
      });
      const sizes = sent && sent.photo ? sent.photo : [];
      const last = sizes.length ? sizes[sizes.length - 1] : null;
      if (last && last.file_id) {
        bannerFileId = last.file_id;
        await kv.set('banner:file_id', bannerFileId, { ttl: 30 * 24 * 60 * 60 });
      }
      if (sent && sent.message_id) {
        try {
          await api.deleteMessage({ chat_id: chatId, message_id: sent.message_id });
        } catch {
          // photo may remain if delete is denied
        }
      }
    } catch (error) {
      bannerFileId = bannerFileId || null;
      return {
        ok: true,
        appId,
        menu_button: { type: 'commands' },
        browse: miniAppBrowseUrl(appId),
        bannerUrl,
        bannerFileId,
        bannerError: String(error && error.description ? error.description : error),
      };
    }
  }

  return {
    ok: true,
    appId,
    menu_button: { type: 'commands' },
    browse: miniAppBrowseUrl(appId),
    bannerUrl,
    bannerFileId,
  };
}
