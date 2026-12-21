// handlers/callback_query.js — always answerCallbackQuery (spec §6.2).

import { processCallback } from '../lib/bot/pipeline.js';
import { createPlatformDeps } from '../lib/bot/platform.js';
import '../lib/bot/loadScreens.js';

export default async function callbackQueryHandler(query) {
  const deps = await createPlatformDeps();
  return processCallback(query, deps);
}
