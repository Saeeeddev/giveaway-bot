import { EndpointError } from 'sdk';
import { handleGetGiveaway } from '../lib/giveaways/joinDispatch.js';
import { withMiniappCopy } from '../lib/giveaways/browse.js';
import { createPlatformDeps } from '../lib/bot/platform.js';

export default async function getGiveaway(input, ctx) {
  try {
    return withMiniappCopy(await handleGetGiveaway(input || {}, ctx || {}, await createPlatformDeps()));
  } catch (error) {
    if (error && error.code) {
      throw new EndpointError(error.message || String(error.code), { code: error.code, ...error.parameters });
    }
    throw error;
  }
}
