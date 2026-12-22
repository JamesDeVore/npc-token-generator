import assert from 'node:assert/strict';
import test from 'node:test';
import { stampManifest } from '../scripts/stamp-manifest.mjs';
import manifest from '../static/module.json' with { type: 'json' };

test('stamps version and download from the tag, keeping the stable manifest URL', () => {
  const stamped = stampManifest(manifest, 'v1.2.3');
  assert.equal(stamped.version, '1.2.3');
  assert.equal(stamped.download, 'https://github.com/JamesDeVore/npc-token-generator/releases/download/v1.2.3/module.zip');
  assert.equal(stamped.manifest, manifest.manifest);
});

test('rejects tags that are not vX.Y.Z', () => {
  for (const tag of ['', '1.2.3', 'v1.2', 'v1.2.3.4', 'v01.2.3', 'v1.2.3-beta', 'va.b.c']) {
    assert.throws(() => stampManifest(manifest, tag), /vX\.Y\.Z/, tag);
  }
});
