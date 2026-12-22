import { MODULE_ID, OPENAI_KEY_SETTING, PROVIDER_SETTING } from './constants.js';
import { DEFAULT_PROVIDER, providers } from './providers/index.js';

export function registerProviderSetting() {
  const choices = Object.keys(providers).map((id) => [id, `NPCTOKEN.Settings.Provider.Choices.${id}`]);
  game.settings.register(MODULE_ID, PROVIDER_SETTING, {
    name: 'NPCTOKEN.Settings.Provider.Name',
    hint: 'NPCTOKEN.Settings.Provider.Hint',
    scope: 'world',
    config: true,
    type: String,
    choices: Object.fromEntries(choices),
    default: DEFAULT_PROVIDER,
  });
}

function passwordInput(field, config) {
  const input = foundry.applications.fields.createTextInput(config);
  input.type = 'password';
  input.autocomplete = 'new-password';
  return input;
}

/**
 * The key is client-scoped: world settings are sent to every player, this one stays in the GM's browser.
 * Call once `game.user` exists, so players are not shown the field.
 */
export function registerKeySetting() {
  game.settings.register(MODULE_ID, OPENAI_KEY_SETTING, {
    name: 'NPCTOKEN.Settings.OpenAIKey.Name',
    hint: 'NPCTOKEN.Settings.OpenAIKey.Hint',
    scope: 'client',
    config: game.user.isGM,
    type: new foundry.data.fields.StringField(),
    input: passwordInput,
    default: '',
  });
}
