import { EndpointError } from 'sdk';
import { handleListActiveGiveaways } from '../lib/giveaways/browse.js';
import { createPlatformDeps } from '../lib/bot/platform.js';

export default async function listActiveGiveaways(input, ctx) {
  try {
    return await handleListActiveGiveaways(input || {}, ctx || {}, await createPlatformDeps());
  } catch (error) {
    if (error && error.code) {
      throw new EndpointError(error.message || String(error.code), { code: error.code, ...error.parameters });
    }
    throw error;
  }
}
