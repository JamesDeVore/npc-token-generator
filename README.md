# NPC Token Generator

Create token and actor images on the fly in Foundry VTT. Describe a character, pick the image you like, and the module saves it and puts it on the actor or token.

It works with any game system. You need your own API key from OpenAI or Google Gemini.

<p align="center">
  <img width="480" alt="The Create token window with two generated goblin bandits to choose from" src="https://github.com/user-attachments/assets/759e9018-3a8b-48f0-9b7e-a534248cfb41">
</p>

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

### Make a new character

Click the magic wand at the top of the Actors sidebar. This can make an actor, or just a token with no actor.

<img width="480" alt="The Create token window with a name, prompt, style and two reference images filled in" src="https://github.com/user-attachments/assets/cb95eec6-3087-44a2-be6e-c355dc4782d4">

1. Enter a name and describe the character.
2. Pick a style and add reference images if you want them.
3. Choose how many images to generate, from 1 to 4, and click **Generate**.
4. Click the image you want.

### Change an existing actor or token

Right-click the actor in the Actors sidebar and choose **Generate token art**. For a token on the scene, right-click it and click the magic wand.

<img width="300" alt="An actor's right-click menu with Generate token art at the bottom" src="https://github.com/user-attachments/assets/4517bc09-09ac-4a74-8237-1491093a496c">

The actor's name, notes and items are filled in for you under **Character details**. Edit them, or add to them in the prompt.

<img width="480" alt="The Generate token art window with the actor's details filled in" src="https://github.com/user-attachments/assets/5bcd6085-50f6-45c7-aee0-562b0a054ee2">

Under **Apply to**, choose what gets the new image: the portrait, the prototype token or the actor's tokens on the current scene. **Revert to previous art** undoes the last change.

### Reference images

Reference images guide the model towards a look or art style. Attach up to 4 each time, or set defaults in the module settings to add them to every new window.

## Good to know

- Players can generate art for actors they own, using the GM's key. A GM must be online.
- The module has no spending cap. Set a limit with your provider if you want one.
- **Character details** are sent to the provider with your prompt. Clear anything you don't want to share first.

## Help

Report bugs or ask for features in [GitHub Issues](https://github.com/JamesDeVore/npc-token-generator/issues). To work on the code, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
