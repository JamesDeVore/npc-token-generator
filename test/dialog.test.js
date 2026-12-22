import assert from 'node:assert/strict';
import test from 'node:test';
import { providers } from '../src/providers/index.js';

/** Just enough of ApplicationV2 to drive the dialog's handlers. */
class Application {
  element = {
    elements: { prompt: { value: 'goblin' }, portrait: { checked: true }, prototype: { checked: true } },
  };

  async render() {
    this.rendered = true;
    return this;
  }

  _onClose() {}
}

test('attached refs reach the provider as Blobs, within its limit, and are revoked', async (t) => {
  const calls = [];
  const warnings = [];
  globalThis.foundry = {
    applications: { api: { ApplicationV2: Application, HandlebarsApplicationMixin: (Base) => Base } },
  };
  globalThis.game = { settings: { get: () => 'stub' }, i18n: { localize: (key) => key, format: (key) => key } };
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.CONST = { DEFAULT_TOKEN: 'icons/svg/mystery-man.svg' };
  providers.stub = {
    capabilities: { maxRefs: 1 },
    generate: async (request) => {
      calls.push(request);
      return [];
    },
  };
  t.after(() => delete providers.stub);
  const fetchMock = t.mock.method(globalThis, 'fetch', async () =>
    new Response('art', { headers: { 'Content-Type': 'image/png' } }));
  const revoke = t.mock.method(URL, 'revokeObjectURL');

  const { openGenerateDialog } = await import('../src/dialog.js');
  const actor = { id: 'abc', img: CONST.DEFAULT_TOKEN };
  const dialog = await openGenerateDialog(actor);
  const { actions, form } = dialog.constructor.DEFAULT_OPTIONS;

  await actions.currentArt.call(dialog);
  assert.equal(fetchMock.mock.callCount(), 0);

  actor.img = 'worlds/w/goblin.png';
  await actions.currentArt.call(dialog);
  await actions.currentArt.call(dialog);
  assert.deepEqual(warnings, ['NPCTOKEN.Error.NoArt', 'NPCTOKEN.Error.RefLimit']);

  await form.handler.call(dialog, null, null, { object: { prompt: 'goblin' } });
  assert.equal(calls[0].refs.length, 1);
  assert.ok(calls[0].refs[0] instanceof Blob);

  dialog._onClose();
  assert.equal(revoke.mock.callCount(), 1);
});
