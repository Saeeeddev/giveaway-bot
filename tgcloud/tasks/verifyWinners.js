// tasks/verifyWinners.js — 25/run, same-seed redraw, finish (spec §9.5).

import { runVerifyWinners } from '../lib/giveaways/drawDispatch.js';
import { createDrawTaskDeps } from '../lib/bot/drawPlatform.js';
import { trackTaskDone } from '../lib/queues.js';

export default async function verifyWinners(input = {}) {
  const deps = await createDrawTaskDeps();
  try {
    return await runVerifyWinners(input, deps);
  } finally {
    await trackTaskDone(deps.kv, 'verifyWinners');
  }
}
