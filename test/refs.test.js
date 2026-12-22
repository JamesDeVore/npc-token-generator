import assert from 'node:assert/strict';
import test from 'node:test';
import { refLimit, sortRefs } from '../src/refs.js';

const png = new Blob(['a'], { type: 'image/png' });

test('the limit is the smaller of 4 and the provider maximum', () => {
  assert.deepEqual([0, 3, 4, 16].map(refLimit), [0, 3, 4, 4]);
});

test('attaches only what fits and counts the rest', () => {
  assert.deepEqual(sortRefs([png, png, png], 2, 4), { accepted: [png, png], rejected: 0, extra: 1 });
  assert.deepEqual(sortRefs([png], 4, 3), { accepted: [], rejected: 0, extra: 1 });
});

test('rejects unsupported types and oversized images', () => {
  const svg = new Blob(['<svg/>'], { type: 'image/svg+xml' });
  const text = new Blob(['hi'], { type: 'text/plain' });
  const huge = { type: 'image/png', size: 20 * 1024 * 1024 + 1 };
  assert.deepEqual(sortRefs([svg, text, huge, png], 0, 4), { accepted: [png], rejected: 3, extra: 0 });
});
