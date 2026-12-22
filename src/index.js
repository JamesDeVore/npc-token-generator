import { MODULE_ID } from './constants.js';
import { openGenerateDialog } from './dialog.js';
import { registerKeySettings, registerPresetSetting, registerProviderSetting } from './settings.js';

Hooks.once('init', () => {
  console.log(`${MODULE_ID} | init`);
  registerProviderSetting();
  registerPresetSetting();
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

Hooks.on('renderTokenHUD', (hud, element) => {
  // An unlinked token's own actor is a throwaway copy without a prototype token, so use the world actor.
  const actor = hud.document.baseActor;
  if (!game.user.isGM || !actor) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'control-icon';
  button.dataset.tooltip = 'NPCTOKEN.GenerateTokenArt';
  button.ariaLabel = game.i18n.localize('NPCTOKEN.GenerateTokenArt');
  button.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i>';
  button.addEventListener('click', () => openGenerateDialog(actor, { fromToken: true }));
  element.querySelector('.col.left').append(button);
});
