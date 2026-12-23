import { DEFAULT_REF_SETTINGS, MODULE_ID, OPENAI_QUALITY_SETTING, PRESET_SETTING, PROVIDER_SETTING } from './constants.js';
import { DEFAULT_PRESETS } from './presets.js';
import { DEFAULT_PROVIDER, providers } from './providers/index.js';
import { DEFAULT_QUALITY, QUALITIES } from './providers/openai.js';

/** Registers the world setting for the image provider. */
export function registerProviderSetting() {
  const choices = Object.keys(providers).map((id) => [id, `NPCTOKEN.Settings.Provider.Choices.${id}`]);
  game.settings.register(MODULE_ID, PROVIDER_SETTING, {
    name: 'NPCTOKEN.Settings.Provider.Name',
    scope: 'world',
    config: true,
    type: String,
    choices: Object.fromEntries(choices),
    default: DEFAULT_PROVIDER,
  });
}

/** Registers the world setting for OpenAI's image quality, which sets the price. */
export function registerQualitySetting() {
  const choices = QUALITIES.map((id) => [id, `NPCTOKEN.Settings.OpenAIQuality.Choices.${id}`]);
  game.settings.register(MODULE_ID, OPENAI_QUALITY_SETTING, {
    name: 'NPCTOKEN.Settings.OpenAIQuality.Name',
    hint: 'NPCTOKEN.Settings.OpenAIQuality.Hint',
    scope: 'world',
    config: true,
    type: String,
    choices: Object.fromEntries(choices),
    default: DEFAULT_QUALITY,
  });
}

/**
 * Settings input with room for several lines.
 * @param {DataField} field
 * @param {object} config
 * @returns {HTMLTextAreaElement}
 */
function textareaInput(field, config) {
  return foundry.applications.fields.createTextareaInput({ ...config, rows: 6 });
}

/** Registers the world setting for the style presets, stored as the text `parsePresets` reads. */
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

/**
 * Settings input that hides the key and keeps the browser from filling in a saved password.
 * @param {DataField} field
 * @param {object} config
 * @returns {HTMLInputElement}
 */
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

/** Image paths the GM picks once; every dialog opens with them attached. Needs i18n for the numbered names. */
export function registerDefaultRefSettings() {
  DEFAULT_REF_SETTINGS.forEach((key, index) => game.settings.register(MODULE_ID, key, {
    name: game.i18n.format('NPCTOKEN.Settings.DefaultRef.Name', { number: index + 1 }),
    hint: index === 0 ? 'NPCTOKEN.Settings.DefaultRef.Hint' : '',
    scope: 'world',
    config: true,
    type: String,
    filePicker: 'image',
    default: '',
  }));
}

/**
 * Paths of the default reference images the GM has set.
 * @returns {string[]}
 */
export const defaultRefPaths = () => DEFAULT_REF_SETTINGS.map((key) => game.settings.get(MODULE_ID, key)).filter(Boolean);
