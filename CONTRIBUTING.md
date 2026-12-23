# Contributing

Report bugs and suggest features in [GitHub Issues](https://github.com/JamesDeVore/npc-token-generator/issues). For anything bigger than a small fix, open an issue before you write code. [SPEC.md](SPEC.md) says what the module is meant to do and what is out of scope.

For a bug, fill in the bug report form. Check that any console output you paste doesn't show your API key.

## Set up

You need Node 24, which is what the release build uses, and a copy of Foundry VTT v13 or v14.

```
git clone https://github.com/JamesDeVore/npc-token-generator.git
cd npc-token-generator
npm install
npm run build
```

Then link the build into Foundry's user data folder. The link must be named `npc-token-generator`:

```
ln -s "$PWD/dist" /path/to/foundrydata/Data/modules/npc-token-generator
```

Restart Foundry and enable the module in a world. While you work, `npm run dev` rebuilds `dist/` each time you save. Reload the browser to see the change.

To avoid paying for images, set the image provider to **Placeholder images (testing only)** in the module settings. It works offline and needs no key.

## Before you open a pull request

1. Run `npm run check`. It runs the linter, the tests and the build. GitHub runs the same command on every pull request.
2. Add or update a test in `test/` if you changed logic. Tests must not call a paid API.
3. Try the change in Foundry, and say in the pull request which version you used. If it touches the relay or uploads, try it as a player too.
4. Leave `version` in `static/module.json` alone. Pushing a new version to `main` publishes a release.

## Code

The conventions are in [AGENTS.md](AGENTS.md) and apply to people as well as coding agents. These matter most:

- The API key must never reach a player's browser. Players' requests go over the module socket to the GM's browser, which calls the provider.
- Treat everything a player sends over the socket as untrusted. Check it in `src/relay.js`.
- Text that users see goes in `static/lang/en.json`, not in the code.
- Ask before adding a dependency.

## Add an image provider

1. Create `src/providers/<id>.js`. Export `generate` and `capabilities`, plus `keySetting` if the provider needs a key. The `Provider` type in `src/providers/index.js` describes each one.
2. Add the key's setting name to `src/constants.js`.
3. Add the provider to `providers` in `src/providers/index.js`. The settings menu picks it up from there.
4. Add its name and key labels to `static/lang/en.json`, next to the existing ones.
5. Test it in `test/providers.test.js` with a stubbed `fetch`.

## License

Contributions are released under the [MIT license](LICENSE).
