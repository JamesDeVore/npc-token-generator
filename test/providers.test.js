import assert from 'node:assert/strict';
import test from 'node:test';
import { providers } from '../src/providers/index.js';

const request = { prompt: 'a <goblin> & "friend"', refs: [], n: 4, size: 512, transparent: false };

test('every provider declares its capabilities', () => {
  for (const { capabilities, generate } of Object.values(providers)) {
    assert.equal(typeof capabilities.transparent, 'boolean');
    assert.equal(typeof capabilities.maxRefs, 'number');
    assert.equal(typeof generate, 'function');
  }
});

test('fake provider returns n distinct image blobs with the prompt escaped', async () => {
  const blobs = await providers.fake.generate(request);
  const svgs = await Promise.all(blobs.map((blob) => blob.text()));

  assert.equal(blobs.length, 4);
  assert.ok(blobs.every((blob) => blob instanceof Blob && blob.type === 'image/svg+xml'));
  assert.equal(new Set(svgs).size, 4);
  assert.ok(svgs[0].includes('a &#60;goblin&#62; &#38; &#34;friend&#34;'));
  assert.ok(svgs[0].includes('width="512"'));
});

test('fake provider drops the background when transparent', async () => {
  const [blob] = await providers.fake.generate({ ...request, n: 1, transparent: true });
  assert.ok(!(await blob.text()).includes('<rect'));
});
