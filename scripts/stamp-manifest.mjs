import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// No pre-release suffixes: every release becomes "latest", which all installs update to.
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/**
 * The manifest with `download` pointing at the release for its version. Throws unless the version is X.Y.Z.
 * @param {{ version: string, url: string }} manifest
 */
export function stampManifest(manifest) {
  const { version, url } = manifest;
  if (!VERSION.test(version)) throw new Error(`Version "${version}" is not of the form X.Y.Z`);
  return {
    ...manifest,
    download: `${url}/releases/download/v${version}/module.zip`,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL('../dist/module.json', import.meta.url);
  const manifest = stampManifest(JSON.parse(await readFile(path, 'utf8')));
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`);
}
