// tasks/publishResults.js — channel results per resultsInChannel (spec §9.7; L2).

import { runPublishResults } from '../lib/giveaways/drawDispatch.js';
import { createDrawTaskDeps } from '../lib/bot/drawPlatform.js';
import { trackTaskDone } from '../lib/queues.js';

export default async function publishResults(input = {}) {
  const deps = await createDrawTaskDeps();
  try {
    return await runPublishResults(input, deps);
  } finally {
    await trackTaskDone(deps.kv, 'publishResults');
  }
}
