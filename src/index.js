import { MODULE_ID } from './constants.js';
import { openGenerateDialog } from './dialog.js';
import { registerKeySettings, registerProviderSetting } from './settings.js';

Hooks.once('init', () => {
  console.log(`${MODULE_ID} | init`);
  registerProviderSetting();
});

Hooks.once('ready', registerKeySettings);

Hooks.on('getActorContextOptions', (directory, options) => {
  options.push({
    name: 'NPCTOKEN.GenerateTokenArt',
    icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
    condition: () => game.user.isGM,
    callback: (li) => openGenerateDialog(game.actors.get(li.dataset.entryId)),
  });
});
