import assert from 'node:assert/strict';
import test from 'node:test';
import { stampManifest } from '../scripts/stamp-manifest.mjs';
import manifest from '../static/module.json' with { type: 'json' };

test('stamps the download from the version, keeping the stable manifest URL', () => {
  const stamped = stampManifest({ ...manifest, version: '1.2.3' });
  assert.equal(stamped.version, '1.2.3');
  assert.equal(stamped.download, 'https://github.com/JamesDeVore/npc-token-generator/releases/download/v1.2.3/module.zip');
  assert.equal(stamped.manifest, manifest.manifest);
});

test('rejects versions that are not X.Y.Z', () => {
  for (const version of ['', 'v1.2.3', '1.2', '1.2.3.4', '01.2.3', '1.2.3-beta', 'a.b.c']) {
    assert.throws(() => stampManifest({ ...manifest, version }), /X\.Y\.Z/, version);
  }
});
