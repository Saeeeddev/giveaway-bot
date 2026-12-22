// tasks/verifyWinners.js — 25/run, same-seed redraw, finish (spec §9.5).

import { runVerifyWinners } from '../lib/giveaways/drawDispatch.js';
import { createDrawTaskDeps } from '../lib/bot/drawPlatform.js';

export default async function verifyWinners(input = {}) {
  const deps = await createDrawTaskDeps();
  return runVerifyWinners(input, deps);
}
