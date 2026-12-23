import assert from 'node:assert/strict';
import test from 'node:test';
import { placeToken, placeTokenOnly } from '../src/create.js';

test('tokens land on the viewed level in v14, whatever level the prototype names', async () => {
  const placed = [];
  globalThis.CONST = { GRID_SNAPPING_MODES: { TOP_LEFT_VERTEX: 1 } };
  globalThis.game = { user: { can: () => true } };
  globalThis.canvas = {
    stage: { pivot: { x: 500, y: 400 } },
    grid: { sizeX: 100, sizeY: 100, getSnappedPoint: (point) => point },
    scene: { createEmbeddedDocuments: async (type, data) => placed.push(...data) },
    level: { id: 'upstairs', elevation: { base: 10 } },
  };
  const source = { name: 'Snik', level: 'defaultLevel0000', elevation: 0 };
  await placeToken({ getTokenDocument: async () => ({ width: 1, height: 1, toObject: () => source }) });
  await placeTokenOnly('Snik', 'a.webp');

  assert.deepEqual(placed.map(({ level, elevation }) => [level, elevation]), [['upstairs', 10], ['upstairs', 10]]);
});
