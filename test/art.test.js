import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyArt, artFilename, artSnapshot, artUpdate, hasTargets, revertArt, revertPayloads, sceneTokens, tokenArtFolder, tokenUpdates,
} from '../src/art.js';

const PREVIOUS = 'flags.npc-token-generator.==previous';
const CLEAR = 'flags.npc-token-generator.-=previous';
const NEW = 'worlds/w/token-art/x.svg';
const BOTH = { portrait: true, prototype: true, tokens: [] };

/** A stand-in for Foundry's Collection: a Map by id with filter(). */
class Docs extends Map {
  constructor(docs) {
    super(docs.map((doc) => [doc.id, doc]));
  }

  filter(predicate) {
    return [...this.values()].filter(predicate);
  }
}

const token = (id, actorId, src) => ({ id, actorId, texture: { src } });

/** Stubs the Foundry globals applyArt touches and records what it does with them. */
function stubFoundry({ mkdirError, uploadResponse = { path: 'worlds/w/token-art/x.svg' }, generation = 13 } = {}) {
  const calls = { uploads: [], updates: [], tokenUpdates: [] };
  const picker = {
    createDirectory: async () => {
      if (mkdirError) throw new Error(mkdirError);
    },
    upload: async (source, path, file) => {
      calls.uploads.push({ source, path, name: file.name });
      return uploadResponse;
    },
  };
  globalThis.foundry = { applications: { apps: { FilePicker: { implementation: picker } } } };
  globalThis.game = { release: { generation }, world: { id: 'w' }, i18n: { localize: (key) => key } };
  const scene = {
    id: 's1',
    tokens: new Docs([token('t1', 'abc', 't1.png'), token('t2', 'other', 't2.png')]),
    updateEmbeddedDocuments: async (type, updates) => calls.tokenUpdates.push({ type, updates }),
  };
  globalThis.game.scenes = new Docs([scene]);
  const actor = {
    id: 'abc',
    name: 'Goblin Boss',
    img: 'old.png',
    prototypeToken: { texture: { src: 'proto.png' } },
    update: async (data) => calls.updates.push(data),
  };
  return { actor, scene, calls };
}

const blob = new Blob(['<svg/>'], { type: 'image/svg+xml' });

test('builds the folder, filename and update payload', () => {
  assert.equal(tokenArtFolder('my-world'), 'worlds/my-world/token-art');
  assert.equal(artFilename({ name: 'Grünk, the "Boss"!', id: 'abc' }, 'image/png', 5), 'grunk-the-boss-5.png');
  assert.equal(artFilename({ name: 'ゴブリン', id: 'abc' }, 'image/svg+xml', 5), 'abc-5.svg');
});

test('builds payloads for each target combination', () => {
  assert.deepEqual(artUpdate('a.png', BOTH), { img: 'a.png', 'prototypeToken.texture.src': 'a.png' });
  assert.deepEqual(artUpdate('a.png', { portrait: true }), { img: 'a.png' });
  assert.deepEqual(artUpdate('a.png', { prototype: true }), { 'prototypeToken.texture.src': 'a.png' });
  assert.deepEqual(artUpdate('a.png', {}), {});
  assert.deepEqual(tokenUpdates('a.png', [token('t1', 'abc', 'o.png')]), [{ _id: 't1', 'texture.src': 'a.png' }]);
});

test('finds only this actor\'s tokens, and none without a scene', () => {
  const { actor, scene } = stubFoundry();
  assert.deepEqual(sceneTokens(scene, actor).map(({ id }) => id), ['t1']);
  assert.deepEqual(sceneTokens(null, actor), []);
});

test('snapshots only the targets being changed', () => {
  const { actor, scene } = stubFoundry();
  const tokens = sceneTokens(scene, actor);
  assert.deepEqual(artSnapshot(actor, { portrait: true, scene, tokens: [] }), { img: 'old.png' });
  assert.deepEqual(artSnapshot(actor, { prototype: true, scene, tokens: [] }), { prototype: 'proto.png' });
  assert.deepEqual(artSnapshot(actor, { scene, tokens }), { tokens: { s1: { t1: 't1.png' } } });
});

test('revert restores the stored art, clears the flag and skips what is gone', () => {
  const { scene } = stubFoundry();
  const previous = { img: 'old.png', tokens: { s1: { t1: 't1.png', gone: 'g.png' }, deleted: { t9: 'n.png' } } };
  assert.deepEqual(revertPayloads(previous, game.scenes), {
    actor: { img: 'old.png', [CLEAR]: null },
    scenes: [{ scene, updates: [{ _id: 't1', 'texture.src': 't1.png' }] }],
  });
});

test('uploads one image and applies it, even if the folder exists', async () => {
  const { actor, calls } = stubFoundry({ mkdirError: 'EEXIST: file already exists' });
  await applyArt(actor, blob, BOTH);

  assert.equal(calls.uploads.length, 1);
  assert.equal(calls.uploads[0].path, 'worlds/w/token-art');
  assert.match(calls.uploads[0].name, /^goblin-boss-\d+\.svg$/);
  assert.deepEqual(calls.updates, [{
    img: NEW,
    'prototypeToken.texture.src': NEW,
    [PREVIOUS]: { img: 'old.png', prototype: 'proto.png' },
  }]);
  assert.deepEqual(calls.tokenUpdates, []);
});

test('applies to placed tokens alone', async () => {
  const { actor, scene, calls } = stubFoundry();
  await applyArt(actor, blob, { scene, tokens: sceneTokens(scene, actor) });

  assert.deepEqual(calls.updates, [{ [PREVIOUS]: { tokens: { s1: { t1: 't1.png' } } } }]);
  assert.deepEqual(calls.tokenUpdates, [{ type: 'Token', updates: [{ _id: 't1', 'texture.src': NEW }] }]);
});

test('any one ticked target is enough', () => {
  assert.equal(hasTargets({ tokens: [] }), false);
  assert.equal(hasTargets({ portrait: true, tokens: [] }), true);
  assert.equal(hasTargets({ prototype: true, tokens: [] }), true);
  assert.equal(hasTargets({ tokens: [{}] }), true);
});

test('reverts tokens and actor from the flag, and does nothing without one', async () => {
  const { actor, calls } = stubFoundry();
  actor.getFlag = () => undefined;
  await revertArt(actor);
  assert.deepEqual(calls.updates, []);

  actor.getFlag = () => ({ prototype: 'proto.png', tokens: { s1: { t1: 't1.png' } } });
  await revertArt(actor);
  assert.deepEqual(calls.updates, [{ 'prototypeToken.texture.src': 'proto.png', [CLEAR]: null }]);
  assert.equal(calls.tokenUpdates.length, 1);
});

test('v14 replaces and clears the flag with operators', async () => {
  const { actor, calls } = stubFoundry({ generation: 14 });
  foundry.data = {
    operators: {
      ForcedReplacement: { create: (value) => ({ replacement: value }) },
      ForcedDeletion: { create: () => 'deletion' },
    },
  };
  const flag = 'flags.npc-token-generator.previous';
  await applyArt(actor, blob, { portrait: true, tokens: [] });
  actor.getFlag = () => ({ img: 'old.png' });
  await revertArt(actor);
  assert.deepEqual(calls.updates, [
    { img: NEW, [flag]: { replacement: { img: 'old.png' } } },
    { img: 'old.png', [flag]: 'deletion' },
  ]);
});

test('leaves the actor alone when the folder or upload fails', async () => {
  for (const failure of [{ mkdirError: 'permission denied' }, { uploadResponse: false }]) {
    const { actor, calls } = stubFoundry(failure);
    await assert.rejects(applyArt(actor, blob, BOTH));
    assert.deepEqual(calls.updates, []);
  }
});
