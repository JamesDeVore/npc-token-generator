import { MODULE_ID, PRESET_SETTING, PROVIDER_SETTING } from './constants.js';
import { DEFAULT_PRESETS } from './presets.js';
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

function textareaInput(field, config) {
  return foundry.applications.fields.createTextareaInput({ ...config, rows: 6 });
}

export function registerPresetSetting() {
  game.settings.register(MODULE_ID, PRESET_SETTING, {
    name: 'NPCTOKEN.Settings.StylePresets.Name',
    hint: 'NPCTOKEN.Settings.StylePresets.Hint',
    scope: 'world',
    config: true,
    type: new foundry.data.fields.StringField(),
    input: textareaInput,
    default: DEFAULT_PRESETS,
  });
}

function passwordInput(field, config) {
  const input = foundry.applications.fields.createTextInput(config);
  input.type = 'password';
  input.autocomplete = 'new-password';
  return input;
}

/**
 * Keys are client-scoped: world settings are sent to every player, these stay in the GM's browser.
 * Call once `game.user` exists, so players are not shown the fields.
 */
export function registerKeySettings() {
  for (const { keySetting } of Object.values(providers)) {
    if (!keySetting) continue;
    game.settings.register(MODULE_ID, keySetting.key, {
      name: `${keySetting.label}.Name`,
      hint: `${keySetting.label}.Hint`,
      scope: 'client',
      config: game.user.isGM,
      type: new foundry.data.fields.StringField(),
      input: passwordInput,
      default: '',
    });
  }
}
