import { EndpointError } from 'sdk';
import { handleSetLanguage } from '../lib/giveaways/browse.js';
import { setLang } from '../lib/users/language.js';
import { createPlatformDeps } from '../lib/bot/platform.js';

export default async function setLanguage(input, ctx) {
  try {
    const deps = await createPlatformDeps();
    return await handleSetLanguage(input || {}, ctx || {}, {
      ...deps,
      setLang: (tgId, lang) =>
        setLang({
          cache: deps.cache,
          saveUserLang: deps.saveUserLang,
          tgId,
          lang,
        }),
    });
  } catch (error) {
    if (error && error.code) {
      throw new EndpointError(error.message || String(error.code), { code: error.code, ...error.parameters });
    }
    throw error;
  }
}
