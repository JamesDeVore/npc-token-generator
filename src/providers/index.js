import { MODULE_ID, PROVIDER_SETTING } from '../constants.js';
import * as fake from './fake.js';
import * as gemini from './gemini.js';
import * as openai from './openai.js';

export const providers = { openai, gemini, fake };

export const DEFAULT_PROVIDER = 'openai';

const hasKey = ({ keySetting }) => Boolean(game.settings.get(MODULE_ID, keySetting.key));

/** The provider the GM selected, unless this browser has no key for it but has one for another provider. */
export function getActiveProvider() {
  const chosen = providers[game.settings.get(MODULE_ID, PROVIDER_SETTING)] ?? providers[DEFAULT_PROVIDER];
  if (!chosen.keySetting || hasKey(chosen)) return chosen;
  return Object.values(providers).find((provider) => provider.keySetting && hasKey(provider)) ?? chosen;
}
