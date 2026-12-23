import assert from 'node:assert/strict';
import test from 'node:test';
import { toWebp } from '../src/webp.js';
import { stubWebp } from './stub-webp.js';

const png = new Blob(['img'], { type: 'image/png' });

test('re-encodes raster images and leaves SVG alone', async () => {
  stubWebp();
  assert.equal((await toWebp(png)).type, 'image/webp');
  const svg = new Blob(['<svg/>'], { type: 'image/svg+xml' });
  assert.equal(await toWebp(svg), svg);
});

test('keeps the original where the browser cannot encode WebP', async () => {
  stubWebp('image/png');
  assert.equal(await toWebp(png), png);
});
