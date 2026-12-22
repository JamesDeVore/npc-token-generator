import assert from 'node:assert/strict';
import test from 'node:test';
import { applyArt, artFilename, artUpdate, tokenArtFolder } from '../src/art.js';

/** Stubs the Foundry globals applyArt touches and records what it does with them. */
function stubFoundry({ mkdirError, uploadResponse = { path: 'worlds/w/token-art/x.svg' } } = {}) {
  const calls = { uploads: [], updates: [] };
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
  globalThis.game = { world: { id: 'w' }, i18n: { localize: (key) => key } };
  const actor = { id: 'abc', name: 'Goblin Boss', update: async (data) => calls.updates.push(data) };
  return { actor, calls };
}

const blob = new Blob(['<svg/>'], { type: 'image/svg+xml' });

test('builds the folder, filename and update payload', () => {
  assert.equal(tokenArtFolder('my-world'), 'worlds/my-world/token-art');
  assert.equal(artFilename({ name: 'Grünk, the "Boss"!', id: 'abc' }, 'image/png', 5), 'grunk-the-boss-5.png');
  assert.equal(artFilename({ name: 'ゴブリン', id: 'abc' }, 'image/svg+xml', 5), 'abc-5.svg');
  assert.deepEqual(artUpdate('a.png'), { img: 'a.png', 'prototypeToken.texture.src': 'a.png' });
});

test('uploads one image and applies it, even if the folder exists', async () => {
  const { actor, calls } = stubFoundry({ mkdirError: 'EEXIST: file already exists' });
  await applyArt(actor, blob);

  assert.equal(calls.uploads.length, 1);
  assert.equal(calls.uploads[0].path, 'worlds/w/token-art');
  assert.match(calls.uploads[0].name, /^goblin-boss-\d+\.svg$/);
  assert.deepEqual(calls.updates, [artUpdate('worlds/w/token-art/x.svg')]);
});

test('leaves the actor alone when the folder or upload fails', async () => {
  for (const failure of [{ mkdirError: 'permission denied' }, { uploadResponse: false }]) {
    const { actor, calls } = stubFoundry(failure);
    await assert.rejects(applyArt(actor, blob));
    assert.deepEqual(calls.updates, []);
  }
});
