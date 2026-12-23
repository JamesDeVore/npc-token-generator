export const MODULE_ID = 'npc-token-generator';
export const PROVIDER_SETTING = 'provider';
export const PRESET_SETTING = 'stylePresets';
export const OPENAI_QUALITY_SETTING = 'openaiQuality';
export const OPENAI_KEY_SETTING = 'openaiApiKey';
export const GEMINI_KEY_SETTING = 'geminiApiKey';
export const DEFAULT_REF_SETTINGS = ['defaultRef1', 'defaultRef2', 'defaultRef3', 'defaultRef4'];

/**
 * Whether this is Foundry v14 or later, where some APIs were renamed.
 * @returns {boolean}
 */
export const isV14 = () => game.release.generation >= 14;
