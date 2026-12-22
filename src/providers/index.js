import * as fake from './fake.js';

export const providers = { fake };

// shortcut: hard-coded active provider, replace with a world setting when a real provider lands.
export const getActiveProvider = () => providers.fake;
