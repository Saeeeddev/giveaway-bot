// tasks/drawGiveaway.js — claim, commit-then-reveal, enqueue verify (spec §9.1–§9.2).

import { runDrawGiveaway } from '../lib/giveaways/drawDispatch.js';
import { createDrawTaskDeps } from '../lib/bot/drawPlatform.js';

export default async function drawGiveaway(input = {}) {
  const deps = await createDrawTaskDeps();
  return runDrawGiveaway(input, deps);
}
