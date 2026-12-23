# npc-token-generator

Foundry VTT v13 and v14 module: create or re-skin tokens with AI-generated art. Design lives in `SPEC.md`.

## Check command

`npm run check` (lint, unit tests, build).

`npm run dev` rebuilds `dist/` on save. Symlink `dist/` into Foundry as `Data/modules/npc-token-generator`.

To release, bump `version` in `static/module.json` and push to `main`; `.github/workflows/release.yml` publishes it.

## Code conventions

- Minimal comments. Inside functions, comment only a why the code cannot show, in one line. Every named function gets JSDoc with its `@param` and `@returns` types; say what the name leaves out, not what it repeats. Foundry lifecycle overrides (`_onRender`) need none. No commented-out code.
- Early returns over nested `if`/`else`. Guard clauses first, happy path last and unindented.
- Plain JavaScript ES modules in `src/`, bundled by webpack into `dist/`. No TypeScript. Static files (`module.json`, `lang/`, `templates/`, `styles/`) live in `static/` and are copied as-is. Use the current Foundry APIs (`foundry.applications.api.ApplicationV2`/`DialogV2`, `foundry.applications.apps.FilePicker`) rather than deprecated globals. Where v14 renamed something, branch on `isV14()`.
- Small functions with one job. Prefer `const`, `async`/`await` and named exports. No default exports, no classes unless Foundry requires one.
- Names say what something is: `generateImages`, not `doStuff`. Booleans read as questions (`isGM`, `canUpload`).
- Every user-facing string goes through `game.i18n.localize`/`format`. No hard-coded English in code.
- Keep the module ID in one exported constant. Never repeat the string literal.
- Fail loudly at boundaries (provider calls, uploads, socket messages): catch, show `ui.notifications.error`, rethrow or return. Don't swallow errors.
- No new dependencies without asking.

## Not visible in the code

- The image API key must never reach player clients: player requests are relayed over the module socket to the GM's client.
- Follow https://foundryvtt.com/article/module-development/ (summarised under "Package conventions" in `SPEC.md`). The built `dist/` folder is the module; it must be installed under a folder named exactly the `id`.
- Providers must stay swappable: one file per provider in `src/providers/`, same `generate()` interface.

## Agent skills

### Issue tracker

GitHub Issues on `JamesDeVore/npc-token-generator`, via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
