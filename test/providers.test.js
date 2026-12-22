import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DEFAULT_PROVIDER, getActiveProvider, providers } from '../src/providers/index.js';
import { buildRequest, parseResponse } from '../src/providers/openai.js';

const request = { prompt: 'a <goblin> & "friend"', refs: [], n: 4, size: 512, transparent: false };

const PNG_BYTES = [137, 80, 78, 71];
const apiImages = (n) => ({ data: Array.from({ length: n }, () => ({ b64_json: btoa(String.fromCharCode(...PNG_BYTES)) })) });

/** Stubs the key setting and fetch, so no provider ever reaches a real API. */
function stubApi(t, { apiKey = 'sk-test', status = 200, body = apiImages(4), fetchError } = {}) {
  globalThis.game = { settings: { get: () => apiKey }, i18n: { localize: (key) => key } };
  return t.mock.method(globalThis, 'fetch', async () => {
    if (fetchError) throw fetchError;
    return new Response(JSON.stringify(body), { status });
  });
}

test('every provider meets the interface contract', async (t) => {
  const en = JSON.parse(await readFile(new URL('../static/lang/en.json', import.meta.url)));
  stubApi(t);
  for (const [id, { capabilities, generate }] of Object.entries(providers)) {
    assert.equal(typeof capabilities.transparent, 'boolean');
    assert.equal(typeof capabilities.maxRefs, 'number');
    assert.ok(en.NPCTOKEN.Settings.Provider.Choices[id], `no setting label for ${id}`);

    const blobs = await generate(request);
    assert.equal(blobs.length, 4);
    assert.ok(blobs.every((blob) => blob instanceof Blob && blob.type.startsWith('image/')));
  }
});

test('active provider follows the setting and falls back on an unknown id', () => {
  for (const [stored, expected] of [['fake', 'fake'], ['openai', 'openai'], ['gone', DEFAULT_PROVIDER]]) {
    globalThis.game = { settings: { get: () => stored } };
    assert.equal(getActiveProvider(), providers[expected]);
  }
});

test('openai request carries the model, count, size, background and key', () => {
  const { method, headers, body } = buildRequest({ ...request, apiKey: 'sk-test', size: 1024 });

  assert.equal(method, 'POST');
  assert.deepEqual(headers, { 'Authorization': 'Bearer sk-test', 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(body), {
    model: 'gpt-image-2.6-flare',
    prompt: request.prompt,
    n: 4,
    size: '1024x1024',
    background: 'opaque',
    output_format: 'png',
  });
  assert.equal(JSON.parse(buildRequest({ ...request, transparent: true }).body).background, 'transparent');
});

test('openai decodes base64 images to PNG blobs', async () => {
  const [blob] = parseResponse(200, apiImages(1));

  assert.equal(blob.type, 'image/png');
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], PNG_BYTES);
});

test('openai errors carry the API message and HTTP status', async (t) => {
  stubApi(t, { status: 401, body: { error: { message: 'Invalid API key' } } });
  await assert.rejects(providers.openai.generate(request), { message: 'Invalid API key (HTTP 401)' });
  assert.throws(() => parseResponse(502, null), { message: 'NPCTOKEN.Error.BadResponse (HTTP 502)' });
});

test('openai does not call the API without a key', async (t) => {
  const fetchMock = stubApi(t, { apiKey: '' });
  await assert.rejects(providers.openai.generate(request), { message: 'NPCTOKEN.Error.MissingKey' });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('openai network errors never repeat the key', async (t) => {
  stubApi(t, { fetchError: new TypeError('Bearer sk-test is an invalid header value') });
  await assert.rejects(providers.openai.generate(request), { message: 'NPCTOKEN.Error.Network' });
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
