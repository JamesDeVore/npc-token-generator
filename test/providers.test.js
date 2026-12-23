import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DEFAULT_PROVIDER, getActiveProvider, providers } from '../src/providers/index.js';
import * as gemini from '../src/providers/gemini.js';
import { buildRequest, DEFAULT_QUALITY, parseResponse, QUALITIES } from '../src/providers/openai.js';

const request = { prompt: 'a <goblin> & "friend"', refs: [], n: 4, size: 512, transparent: false };

const PNG_BYTES = [137, 80, 78, 71];
const apiImages = (n) => ({ data: Array.from({ length: n }, () => ({ b64_json: btoa(String.fromCharCode(...PNG_BYTES)) })) });

const geminiImage = (mimeType = 'image/png') => ({
  status: 'completed',
  steps: [
    { type: 'thought' },
    { type: 'model_output', content: [{ type: 'image', mime_type: mimeType, data: btoa(String.fromCharCode(...PNG_BYTES)) }] },
  ],
});

/** Stubs the key setting and fetch, so no provider ever reaches a real API. */
function stubApi(t, { apiKey = 'sk-test', status = 200, body, fetchError } = {}) {
  globalThis.game = { settings: { get: (_, key) => (key === 'openaiQuality' ? 'low' : apiKey) }, i18n: { localize: (key) => key, format: (key) => key } };
  return t.mock.method(globalThis, 'fetch', async (url) => {
    if (fetchError) throw fetchError;
    const images = url.includes('googleapis') ? geminiImage() : apiImages(4);
    return new Response(JSON.stringify(body ?? images), { status });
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

test('every OpenAI quality has a setting label', async () => {
  const en = JSON.parse(await readFile(new URL('../static/lang/en.json', import.meta.url)));
  assert.deepEqual(Object.keys(en.NPCTOKEN.Settings.OpenAIQuality.Choices), QUALITIES);
  assert.ok(QUALITIES.includes(DEFAULT_QUALITY));
});

test('active provider follows the setting and falls back on an unknown id', () => {
  for (const [stored, expected] of [['fake', 'fake'], ['openai', 'openai'], ['gemini', 'gemini'], ['gone', DEFAULT_PROVIDER]]) {
    globalThis.game = { settings: { get: () => stored } };
    assert.equal(getActiveProvider(), providers[expected]);
  }
});

test('active provider switches to the provider whose key is set', () => {
  const stored = { provider: 'openai', openaiApiKey: '', geminiApiKey: 'g-key' };
  globalThis.game = { settings: { get: (_, key) => stored[key] } };
  assert.equal(getActiveProvider(), providers.gemini);

  stored.geminiApiKey = '';
  assert.equal(getActiveProvider(), providers.openai);
});

test('openai request carries the model, count, size, background and key', () => {
  const { method, headers, body } = buildRequest({ ...request, apiKey: 'sk-test', size: 1024, quality: 'high' });

  assert.equal(method, 'POST');
  assert.deepEqual(headers, { 'Authorization': 'Bearer sk-test', 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(body), {
    model: 'gpt-image-2.6-flare',
    prompt: request.prompt,
    n: 4,
    size: '1024x1024',
    quality: 'high',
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

test('gemini request carries the model, prompt, output format and key header', () => {
  const { method, headers, body } = gemini.buildRequest({ ...request, apiKey: 'g-test', size: 1024 });

  assert.equal(method, 'POST');
  assert.deepEqual(headers, { 'x-goog-api-key': 'g-test', 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(body), {
    model: 'gemini-nano-banana-3',
    input: request.prompt,
    store: false,
    response_format: { type: 'image', mime_type: 'image/png', background: 'opaque', aspect_ratio: '1:1', image_size: '1K' },
  });
  const large = JSON.parse(gemini.buildRequest({ ...request, size: 2048, transparent: true }).body);
  assert.equal(large.response_format.background, 'transparent');
  assert.equal(large.response_format.image_size, '2K');
});

test('gemini makes one request per image and keeps the key out of the URL', async (t) => {
  const fetchMock = stubApi(t, { apiKey: 'g-test' });
  const blobs = await gemini.generate(request);

  assert.equal(blobs.length, 4);
  assert.equal(fetchMock.mock.callCount(), 4);
  assert.ok(fetchMock.mock.calls.every(({ arguments: [url] }) => !url.includes('g-test')));
});

test('gemini decodes the image with the response mime type', async () => {
  const blob = gemini.parseResponse(200, geminiImage('image/jpeg'));

  assert.equal(blob.type, 'image/jpeg');
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], PNG_BYTES);
});

test('gemini errors carry the API or model message and HTTP status', async (t) => {
  stubApi(t, { status: 400, body: [{ error: { message: 'API key not valid.' } }] });
  await assert.rejects(gemini.generate(request), { message: 'API key not valid. (HTTP 400)' });

  const refusal = { steps: [{ type: 'model_output', content: [{ type: 'text', text: 'I cannot draw that.' }] }] };
  assert.throws(() => gemini.parseResponse(200, refusal), { message: 'I cannot draw that. (HTTP 200)' });
  assert.throws(() => gemini.parseResponse(502, null), { message: 'NPCTOKEN.Error.BadResponse (HTTP 502)' });
});

test('gemini does not call the API without a key', async (t) => {
  const fetchMock = stubApi(t, { apiKey: '' });
  await assert.rejects(gemini.generate(request), { message: 'NPCTOKEN.Error.MissingKey' });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('gemini network errors never repeat the key', async (t) => {
  stubApi(t, { fetchError: new TypeError('g-test is an invalid header value') });
  await assert.rejects(gemini.generate(request), { message: 'NPCTOKEN.Error.Network' });
});

const REFS = [new Blob([new Uint8Array(PNG_BYTES)], { type: 'image/png' }), new Blob(['jpg'], { type: 'image/jpeg' })];

test('openai sends refs to the edits endpoint as multipart', async (t) => {
  const fetchMock = stubApi(t);
  await providers.openai.generate({ ...request, refs: REFS });
  const [url, { headers, body }] = fetchMock.mock.calls[0].arguments;

  assert.equal(url, 'https://api.openai.com/v1/images/edits');
  assert.deepEqual(headers, { Authorization: 'Bearer sk-test' });
  const fields = Object.fromEntries([...body].filter(([name]) => name !== 'image[]'));
  assert.deepEqual(fields, {
    model: 'gpt-image-2.6-flare',
    prompt: request.prompt,
    n: '4',
    size: '512x512',
    quality: 'low',
    background: 'opaque',
    output_format: 'png',
  });
  assert.deepEqual(body.getAll('image[]').map(({ name, type }) => [name, type]), [
    ['ref-1.png', 'image/png'],
    ['ref-2.jpeg', 'image/jpeg'],
  ]);
});

test('openai uses the generations endpoint without refs', async (t) => {
  const fetchMock = stubApi(t);
  await providers.openai.generate(request);
  assert.equal(fetchMock.mock.calls[0].arguments[0], 'https://api.openai.com/v1/images/generations');
});

test('gemini sends refs as base64 image parts after the prompt', async (t) => {
  const fetchMock = stubApi(t);
  // Larger than one encoding chunk.
  const large = new Uint8Array(100_000).map((_, index) => index % 251);
  await gemini.generate({ ...request, n: 1, refs: [...REFS, new Blob([large], { type: 'image/webp' })] });
  const { input } = JSON.parse(fetchMock.mock.calls[0].arguments[1].body);

  assert.deepEqual(input.slice(0, 2), [
    { type: 'text', text: request.prompt },
    { type: 'image', mime_type: 'image/png', data: btoa(String.fromCharCode(...PNG_BYTES)) },
  ]);
  assert.equal(input[3].mime_type, 'image/webp');
  assert.equal(input[3].data, Buffer.from(large).toString('base64'));
});
