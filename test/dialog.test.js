import assert from 'node:assert/strict';
import test from 'node:test';
import { combinePrompt } from '../src/presets.js';
import { providers } from '../src/providers/index.js';
import { stubWebp } from './stub-webp.js';

/** Just enough of ApplicationV2 to drive the dialog's handlers. */
class Application {
  element = {
    elements: { prompt: { value: 'goblin' }, preset: { value: '' }, count: { value: '2' }, portrait: { checked: true }, prototype: { checked: true } },
  };

  async render() {
    this.rendered = true;
    return this;
  }

  async _onFirstRender() {}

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
  const actor = { id: 'abc', name: 'Grik', type: 'npc', toObject: () => ({ system: {} }), items: [], img: CONST.DEFAULT_TOKEN };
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
  assert.equal(calls[0].prompt, combinePrompt('goblin', '', '', true));

  dialog.element.elements.preset.value = 'Ink';
  await form.handler.call(dialog, null, null, { object: { prompt: 'goblin' } });
  assert.equal(calls[1].prompt, combinePrompt('goblin', 'ink wash', '', true));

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

  const dialog = await openGenerateDialog({ id: 'def', name: 'Grik', type: 'npc', toObject: () => ({ system: {} }), items: [] });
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
    prompt: { value: 'goblin' }, count: { value: '2' },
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

test('create mode makes an actor with the art, cleans up failures and only places with permission', async (t) => {
  const notices = [];
  const created = [];
  const placed = [];
  const permissions = new Set(['TOKEN_CREATE']);
  let uploadedPath = 'worlds/w/token-art/snik.png';
  stubWebp();
  globalThis.game = {
    user: { isGM: true, can: (name) => permissions.has(name) },
    world: { id: 'w' },
    documentTypes: { Actor: ['base', 'npc', 'odd'] },
    settings: { get: (module, key) => (key === 'stylePresets' ? '' : 'stub') },
    i18n: { localize: (key) => key, format: (key) => key },
  };
  const notify = (message) => notices.push(message);
  globalThis.ui = { notifications: { info: notify, warn: notify, error: notify } };
  globalThis.CONFIG = { Actor: { typeLabels: { npc: 'TYPES.Actor.npc' } } };
  globalThis.CONST = { GRID_SNAPPING_MODES: { TOP_LEFT_VERTEX: 1 } };
  globalThis.canvas = {
    stage: { pivot: { x: 500, y: 400 } },
    grid: { sizeX: 100, sizeY: 100, getSnappedPoint: (point) => point },
    scene: { createEmbeddedDocuments: async (type, data) => placed.push(...data) },
  };
  globalThis.foundry.applications.apps = {
    FilePicker: { implementation: { createDirectory: async () => {}, upload: async () => ({ path: uploadedPath }) } },
  };
  globalThis.Actor = {
    implementation: {
      create: async (data) => {
        const actor = {
          ...data,
          id: 'new',
          update: async (changes) => { actor.changes = changes; },
          delete: async () => { actor.isDeleted = true; },
          getTokenDocument: async () => ({ width: 2, height: 1, toObject: () => ({ name: data.name }) }),
        };
        created.push(actor);
        return actor;
      },
    },
  };
  const prompts = [];
  providers.stub = {
    capabilities: { maxRefs: 0 },
    generate: async ({ prompt }) => {
      prompts.push(prompt);
      return [new Blob(['a'], { type: 'image/png' })];
    },
  };
  t.after(() => delete providers.stub);
  t.mock.method(console, 'error', () => {});

  const { openGenerateDialog } = await import('../src/dialog.js');
  const createFrom = async ({ place }) => {
    const dialog = await openGenerateDialog(null);
    dialog.close = async () => {
      dialog.isClosed = true;
      dialog._onClose();
    };
    dialog.element = {
      elements: {
        prompt: { value: 'goblin' }, preset: { value: '' }, count: { value: '2' },
        actorName: { value: ' Snik ' }, actorType: { value: 'npc' }, place: { checked: place },
      },
    };
    const { actions, form } = dialog.constructor.DEFAULT_OPTIONS;
    const busyStates = [];
    const { render } = dialog;
    dialog.render = async () => {
      const { isBusy, isGenerating } = await dialog._prepareContext();
      if (isBusy) busyStates.push(isGenerating);
      dialog.isClosed = false;
      return render.call(dialog);
    };
    await form.handler.call(dialog, null, null, { object: { prompt: 'goblin' } });
    await actions.pick.call(dialog, null, { dataset: { index: '0' } });
    assert.deepEqual(busyStates, [true]);
    return dialog;
  };

  const dialog = await createFrom({ place: true });
  assert.equal(prompts[0], combinePrompt('goblin', '', 'Name: Snik'));
  const context = await dialog._prepareContext();
  assert.deepEqual([context.isCreate, context.canRevert, context.hasPlacedTokens], [true, false, false]);
  assert.deepEqual(context.types.map(({ type, label }) => [type, label]), [['npc', 'TYPES.Actor.npc'], ['odd', 'odd']]);
  assert.deepEqual([created[0].name, created[0].type], ['Snik', 'npc']);
  assert.deepEqual(created[0].changes, { img: uploadedPath, 'prototypeToken.texture.src': uploadedPath });
  assert.deepEqual(placed, [{ name: 'Snik', x: 400, y: 350 }]);
  assert.equal(dialog.isClosed, true);
  assert.equal(context.images.length, 0);

  permissions.clear();
  notices.length = 0;
  assert.equal((await createFrom({ place: true })).isClosed, true);
  assert.equal(placed.length, 1);
  assert.deepEqual(notices, ['NPCTOKEN.Applying', 'NPCTOKEN.Error.CannotPlace', 'NPCTOKEN.Created']);

  uploadedPath = undefined;
  const reopened = await createFrom({ place: false });
  assert.equal(reopened.isClosed, false);
  assert.equal(created[2].isDeleted, true);
  const { images, isBusy } = await reopened._prepareContext();
  assert.deepEqual([images.length, isBusy], [1, false]);
});

test('actor type defaults to npc, else the first type', async () => {
  const { defaultActorType } = await import('../src/dialog.js');
  assert.equal(defaultActorType([{ type: 'character' }, { type: 'npc' }]), 'npc');
  assert.equal(defaultActorType([{ type: 'hero' }, { type: 'villain' }]), 'hero');
  assert.equal(defaultActorType([]), undefined);
});

test('loading default references does not hold up the first render', async (t) => {
  globalThis.game.settings = { get: (module, key) => (key === 'defaultRef1' ? 'worlds/w/style.png' : '') };
  t.mock.method(globalThis, 'fetch', async () => new Response('art', { headers: { 'Content-Type': 'image/png' } }));

  const { openGenerateDialog } = await import('../src/dialog.js');
  const dialog = await openGenerateDialog({ id: 'ghi', name: 'Grik', type: 'npc', toObject: () => ({ system: {} }), items: [] });
  // Foundry queues renders, so one requested here only starts once the first has finished.
  let finishFirstRender;
  const firstRender = new Promise((resolve) => { finishFirstRender = resolve; });
  const render = t.mock.method(dialog, 'render', () => firstRender);

  const timeout = new Promise((resolve) => { setTimeout(resolve, 100, 'deadlock'); });
  assert.notEqual(await Promise.race([dialog._onFirstRender(), timeout]), 'deadlock');
  finishFirstRender();
  await timeout;
  assert.equal(render.mock.callCount(), 1);
});
