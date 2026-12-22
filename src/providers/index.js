import { MODULE_ID, PROVIDER_SETTING } from '../constants.js';
import * as fake from './fake.js';
import * as gemini from './gemini.js';
import * as openai from './openai.js';

export const providers = { openai, gemini, fake };

export const DEFAULT_PROVIDER = 'openai';

/** The provider the GM selected, or the default if the stored id is no longer registered. */
export const getActiveProvider = () =>
  providers[game.settings.get(MODULE_ID, PROVIDER_SETTING)] ?? providers[DEFAULT_PROVIDER];
