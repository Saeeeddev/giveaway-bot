import { EndpointError } from 'sdk';
import { handleVerifyTask } from '../lib/giveaways/joinDispatch.js';
import { createPlatformDeps } from '../lib/bot/platform.js';

export default async function verifyTask(input, ctx) {
  try {
    return await handleVerifyTask(input || {}, ctx || {}, await createPlatformDeps());
  } catch (error) {
    if (error && error.code) {
      throw new EndpointError(error.message || String(error.code), { code: error.code, ...error.parameters });
    }
    throw error;
  }
}
