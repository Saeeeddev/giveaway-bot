// tasks/notifyWinners.js — paced winner DMs, 25/run (spec §9.7, §10.3).

import { runNotifyWinners } from '../lib/giveaways/drawDispatch.js';
import { createDrawTaskDeps } from '../lib/bot/drawPlatform.js';

export default async function notifyWinners(input = {}) {
  const deps = await createDrawTaskDeps();
  return runNotifyWinners(input, deps);
}
