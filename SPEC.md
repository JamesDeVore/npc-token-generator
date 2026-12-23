# npc-token-generator — spec

Foundry VTT v13 and v14 module. Create a new token, or re-skin an existing one, with AI-generated art. System-agnostic: touches only art fields.

## Entry points
All open the same dialog:
- Actor sidebar right-click → "Generate token art"
- Token HUD button
- "Create token" button in the Actors sidebar header (new actor mode)

## Dialog
- **Mode:** update existing actor, or create new (name + actor type → bare actor, then optionally place on current scene).
- **Prompt:** free text + style preset dropdown. Presets are GM-editable in settings (defaults: "top-down token", "portrait", "painterly").
- **Reference images:** up to 4. Sources: local upload, Foundry FilePicker, "use current art" button.
- **Transparent background:** checkbox, on for token / off for portrait. Hidden if the active provider can't do it.
- **Generate** → 4 options shown → user picks 1. Unpicked images are discarded, never saved.
- **Apply to:** checkboxes for portrait (`actor.img`), prototype token (`prototypeToken.texture.src`), and placed tokens of this actor on the current scene. Portrait + prototype checked by default.
- **Revert:** restores the previous art (one level).

## Providers
- One file per provider in `src/providers/`, each exporting:
  `generate({ prompt, refs, n, size, transparent }) → Promise<Blob[]>`
  plus `capabilities: { transparent: bool, maxRefs: number }`.
- v1: OpenAI, Gemini. Active provider chosen by world setting.
- Before building: verify current API, ref-image limits and transparency support for both.

## Access & keys
- Users: GM, and players on actors they own (Foundry ownership check). Saving requires Foundry's "Upload Files" permission or GM relay.
- API key: client setting shown only to the GM (world settings are sent to every player). Kept in the GM's browser, so entered once per browser.
- Player requests go over the module socket to the active GM client, which calls the provider and uploads the result. GM must be online; show a clear error if not.
- No per-user spending cap.

## Storage
- Chosen image converted to WebP, then uploaded via `FilePicker.upload` to `worlds/<world>/token-art/` (folder configurable).
- Previous art paths stored in `flags.npc-token-generator.previous` for Revert.

## Testing
- Unit tests for the provider interface + dialog logic with a fake provider (no paid calls).
- Manual: local Foundry v13 and v14 worlds, screenshot each entry point and both modes.

## Package conventions
Follows https://foundryvtt.com/article/module-development/.
- Source in `src/` (incl. `src/providers/`), static files in `static/`. Webpack builds `dist/`, which is the module. Installed folder name must equal `id` (`npc-token-generator`).
- Built layout: `module.json`, `scripts/index.js`, `styles/`, `templates/`, `lang/en.json`.
- `module.json`: `id`, `title`, `description`, `version`, `authors`, `compatibility` (`minimum: "13"`, `verified: "14"`), `esmodules` (not `scripts`), `styles`, `languages`, `socket: true`, `url`, `manifest`, `download`, `license`, `readme`, `bugs`, `changelog`.
- Socket event name: `module.npc-token-generator`.
- All UI strings go through `game.i18n` with keys in `lang/en.json`.
- No `system` restriction, no `relationships` (system-agnostic, no dependencies).

## Distribution
- `manifest`: `https://github.com/JamesDeVore/npc-token-generator/releases/latest/download/module.json` (stable URL).
- `download`: per-version zip of `dist/` attached to each GitHub release (`.../releases/download/vX.Y.Z/module.zip`).
- Bump `version` for every release. Not on the Foundry package list until stable.

## Out of scope (v1)
- Cropping / ring editor (use Foundry's Dynamic Token Ring).
- System-specific prompt building. Character details are gathered generically (name, type, items by type, note-like text fields) into an editable field.
- Multi-level art history.
