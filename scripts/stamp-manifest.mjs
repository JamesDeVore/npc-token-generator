import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// No pre-release suffixes: every release becomes "latest", which all installs update to.
const TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function stampManifest(manifest, tag) {
  if (!TAG.test(tag)) throw new Error(`Tag "${tag}" is not of the form vX.Y.Z`);
  return {
    ...manifest,
    version: tag.slice(1),
    download: `${manifest.url}/releases/download/${tag}/module.zip`,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL('../dist/module.json', import.meta.url);
  const manifest = stampManifest(JSON.parse(await readFile(path, 'utf8')), process.argv[2] ?? '');
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`);
}
