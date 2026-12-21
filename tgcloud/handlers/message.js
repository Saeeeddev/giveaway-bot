// handlers/message.js — private-chat commands + /start + staging /q (S2).

import { processMessage } from '../lib/bot/pipeline.js';
import { createPlatformDeps } from '../lib/bot/platform.js';
import '../lib/bot/loadScreens.js';

export default async function messageHandler(message) {
  if (!message || !message.from) return { ok: true, ignored: true };
  const type = message.chat && message.chat.type;
  if (type && type !== 'private') {
    const text = typeof message.text === 'string' ? message.text : '';
    if (!text.startsWith('/')) return { ok: true, ignored: true };
  }
  const deps = await createPlatformDeps();
  return processMessage(message, deps);
}
