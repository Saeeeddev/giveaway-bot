// tasks/publishResults.js — channel results per resultsInChannel (spec §9.7; L2).

import { runPublishResults } from '../lib/giveaways/drawDispatch.js';
import { createDrawTaskDeps } from '../lib/bot/drawPlatform.js';

export default async function publishResults(input = {}) {
  const deps = await createDrawTaskDeps();
  return runPublishResults(input, deps);
}
