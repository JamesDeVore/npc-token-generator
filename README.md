# NPC Token Generator

A Foundry VTT v13 module that creates or re-skins tokens with AI-generated art. It only changes art fields, so it works with any game system.

## Install

In Foundry's setup screen, open Add-on Modules, choose Install Module and paste this manifest URL:

```
https://github.com/JamesDeVore/npc-token-generator/releases/latest/download/module.json
```

Then enable the module in your world.

## Setup

In the module settings, the GM picks an image provider (OpenAI or Google Gemini), enters that provider's API key and can edit the style presets. For OpenAI, the GM also picks the image quality: higher quality costs more per image.

API keys are saved in the GM's browser only, so enter them again on each computer or browser you GM from. The provider bills your key for what you and your players generate. There is no spending cap.

## Use

- Right-click an actor in the sidebar and choose "Generate token art".
- Use the button on the Token HUD.
- Use "Create token" at the top of the Actors sidebar to make a new actor.

Players can generate art for actors they own. **A GM must be online** for this, because player requests go through the GM's browser.

## License

[MIT](LICENSE)
