import { MODULE_ID } from './constants.js';
import { openGenerateDialog } from './dialog.js';
import { onSocketMessage, SOCKET_NAME } from './relay.js';
import { registerDefaultRefSettings, registerKeySettings, registerPresetSetting, registerProviderSetting, registerQualitySetting } from './settings.js';

Hooks.once('init', () => {
  console.log(`${MODULE_ID} | init`);
  registerProviderSetting();
  registerQualitySetting();
  registerPresetSetting();
});

Hooks.once('i18nInit', registerDefaultRefSettings);

Hooks.once('ready', () => {
  registerKeySettings();
  game.socket.on(SOCKET_NAME, onSocketMessage);
});

Hooks.on('getActorContextOptions', (directory, options) => {
  options.push({
    name: 'NPCTOKEN.GenerateTokenArt',
    icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
    condition: (li) => game.user.isGM || Boolean(game.actors.get(li.dataset.entryId)?.isOwner),
    callback: (li) => openGenerateDialog(game.actors.get(li.dataset.entryId)),
  });
});

Hooks.on('renderActorDirectory', (directory, element) => {
  const className = `${MODULE_ID}-create`;
  if (!game.user.can('ACTOR_CREATE') || element.querySelector(`.${className}`)) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = `${className} icon`;
  button.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i>';
  button.dataset.tooltip = 'NPCTOKEN.CreateToken';
  button.ariaLabel = game.i18n.localize('NPCTOKEN.CreateToken');
  button.addEventListener('click', () => openGenerateDialog(null));
  element.querySelector('.header-actions')?.append(button);
});

Hooks.on('renderTokenHUD', (hud, element) => {
  // An unlinked token's own actor is a throwaway copy without a prototype token, so use the world actor.
  const actor = hud.document.baseActor;
  if (!actor || !(game.user.isGM || actor.isOwner)) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'control-icon';
  button.dataset.tooltip = 'NPCTOKEN.GenerateTokenArt';
  button.ariaLabel = game.i18n.localize('NPCTOKEN.GenerateTokenArt');
  button.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i>';
  button.addEventListener('click', () => openGenerateDialog(actor, { fromToken: true }));
  element.querySelector('.col.left').append(button);
});
