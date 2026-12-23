# NPC Token Generator

Create token and actor images on the fly in Foundry VTT. Describe a character, pick the image you like, and the module saves it and puts it on the actor or token.

It works with any game system. You need your own API key from OpenAI or Google Gemini, and they bill you for each image.

## Install

In Foundry's setup screen, open **Add-on Modules**, choose **Install Module** and paste this manifest URL:

```
https://github.com/JamesDeVore/npc-token-generator/releases/latest/download/module.json
```

Then enable the module in your world.

## Setup

As the GM, open the module settings:

1. Choose OpenAI or Google Gemini as the image provider.
2. Paste in your API key for that provider.

The key is saved in your browser only and never sent to players. If you GM from another browser or computer, enter it there too.

You can also edit the style presets, set default reference images and, for OpenAI, choose the image quality. Higher quality costs more.

## Use

Open the generator in one of three ways:

- **Existing actor:** right-click it in the Actors sidebar and choose **Generate token art**.
- **Token on the scene:** right-click it and click the magic wand.
- **New character:** click the magic wand at the top of the Actors sidebar. This can make an actor, or just a token with no actor.

Then:

1. Describe the character. You can also pick a style and attach up to 4 reference images.
2. Choose how many images to generate, from 1 to 4, and click **Generate**.
3. Click the image you want.

For an existing actor, you can apply the image to the portrait, the prototype token and its tokens on the current scene. **Revert to previous art** undoes the last change.

## Good to know

- Players can generate art for actors they own, using the GM's key. A GM must be online.
- The module has no spending cap. Set a limit with your provider if you want one.
- For existing actors, the name, notes and item names are sent to the provider with your prompt. You can edit or clear them in the dialog first.

## Help

Report bugs or ask for features in [GitHub Issues](https://github.com/JamesDeVore/npc-token-generator/issues). To work on the code, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
