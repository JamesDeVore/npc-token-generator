import assert from 'node:assert/strict';
import test from 'node:test';

test('the actor menu entry uses the field names of the running Foundry version', async () => {
  const hooks = {};
  globalThis.Hooks = { on: (name, hook) => { hooks[name] = hook; }, once: () => {} };
  globalThis.foundry = { applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (Base) => Base } } };
  await import('../src/index.js');

  const li = (entryId) => ({ dataset: { entryId } });
  const menuEntry = (generation) => {
    const actors = new Map([['mine', { isOwner: true }], ['theirs', { isOwner: false }]]);
    globalThis.game = { release: { generation }, user: { isGM: false }, actors };
    const options = [];
    hooks.getActorContextOptions(null, options);
    return options[0];
  };

  const v13 = menuEntry(13);
  assert.deepEqual(Object.keys(v13), ['name', 'icon', 'condition', 'callback']);
  assert.deepEqual([v13.condition(li('mine')), v13.condition(li('theirs'))], [true, false]);

  const v14 = menuEntry(14);
  assert.deepEqual(Object.keys(v14), ['label', 'icon', 'visible', 'onClick']);
  assert.deepEqual([v14.visible(li('mine')), v14.visible(li('theirs'))], [true, false]);
});
