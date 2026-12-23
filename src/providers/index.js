import { MODULE_ID, PROVIDER_SETTING } from '../constants.js';
import * as fake from './fake.js';
import * as gemini from './gemini.js';
import * as openai from './openai.js';

/**
 * What every provider file exports.
 * @typedef {object} Provider
 * @property {{ transparent: boolean, maxRefs: number }} capabilities `maxRefs` is the API's own limit; the dialog may allow fewer.
 * @property {{ key: string, label: string }} [keySetting] Setting that holds the API key, and its translation prefix. Omit if no key is needed.
 * @property {(request: GenerateRequest) => Promise<Blob[]>} generate Rejects with a message that is shown to the GM.
 */

/**
 * @typedef {object} GenerateRequest
 * @property {string} prompt
 * @property {Blob[]} refs Reference images: PNG, JPEG or WebP.
 * @property {number} n How many images to return.
 * @property {number} size Width and height in pixels.
 * @property {boolean} transparent
 */

/** @type {Record<string, Provider>} */
export const providers = { openai, gemini, fake };

export const DEFAULT_PROVIDER = 'openai';

/**
 * Whether this browser has a key saved for the provider.
 * @param {Provider} provider
 * @returns {boolean}
 */
const hasKey = ({ keySetting }) => Boolean(game.settings.get(MODULE_ID, keySetting.key));

/**
 * The provider the GM selected, unless this browser has no key for it but has one for another provider.
 * @returns {Provider}
 */
export function getActiveProvider() {
  const chosen = providers[game.settings.get(MODULE_ID, PROVIDER_SETTING)] ?? providers[DEFAULT_PROVIDER];
  if (!chosen.keySetting || hasKey(chosen)) return chosen;
  return Object.values(providers).find((provider) => provider.keySetting && hasKey(provider)) ?? chosen;
}
