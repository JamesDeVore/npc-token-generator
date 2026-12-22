import assert from 'node:assert/strict';
import test from 'node:test';
import { providers } from '../src/providers/index.js';

/** Just enough of ApplicationV2 to drive the dialog's handlers. */
class Application {
  element = {
    elements: { prompt: { value: 'goblin' }, preset: { value: '' }, portrait: { checked: true }, prototype: { checked: true } },
  };

  async render() {
    this.rendered = true;
    return this;
  }

  _onRender() {}

  _onClose() {}
}

test('attached refs reach the provider as Blobs, within its limit, and are revoked', async (t) => {
  const calls = [];
  const warnings = [];
  globalThis.foundry = {
    applications: { api: { ApplicationV2: Application, HandlebarsApplicationMixin: (Base) => Base } },
  };
  globalThis.game = { user: { isGM: true }, settings: { get: (module, key) => (key === 'stylePresets' ? 'Ink: ink wash' : 'stub') }, i18n: { localize: (key) => key, format: (key) => key } };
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
  assert.equal(calls[0].prompt, 'goblin');

  dialog.element.elements.preset.value = 'Ink';
  await form.handler.call(dialog, null, null, { object: { prompt: 'goblin' } });
  assert.equal(calls[1].prompt, 'goblin. Style: ink wash');

  dialog._onClose();
  assert.equal(revoke.mock.callCount(), 1);
});

test('the transparency flag follows the token targets until set by hand', async () => {
  const calls = [];
  const capabilities = { maxRefs: 0, transparent: true };
  providers.stub = {
    capabilities,
    generate: async (request) => {
      calls.push(request.transparent);
      return [];
    },
  };

  const { defaultTransparent, openGenerateDialog } = await import('../src/dialog.js');
  assert.equal(defaultTransparent({ prototype: true, placed: false }), true);
  assert.equal(defaultTransparent({ prototype: false, placed: true }), true);
  assert.equal(defaultTransparent({ prototype: false, placed: false }), false);

  const dialog = await openGenerateDialog({ id: 'def' });
  const { form } = dialog.constructor.DEFAULT_OPTIONS;
  const generate = () => form.handler.call(dialog, null, null, { object: { prompt: 'goblin' } });
  const checkbox = (checked) => {
    const listeners = [];
    return {
      checked,
      addEventListener: (type, listener) => listeners.push(listener),
      toggle() {
        this.checked = !this.checked;
        for (const listener of listeners) listener();
      },
    };
  };
  const elements = {
    prompt: { value: 'goblin' },
    preset: { value: '' },
    portrait: checkbox(true),
    prototype: checkbox(true),
    transparent: checkbox(true),
  };
  dialog.element = { elements, querySelector: () => null };
  dialog._onRender();

  await generate();
  elements.prototype.toggle();
  assert.equal(elements.transparent.checked, false);
  await generate();
  elements.transparent.toggle();
  elements.prototype.toggle();
  elements.prototype.toggle();
  assert.equal(elements.transparent.checked, true);
  await generate();
  capabilities.transparent = false;
  await generate();
  assert.deepEqual(calls, [true, false, true, false]);
  delete providers.stub;
});
