import assert from 'node:assert/strict';
import test from 'node:test';
import { base64ToBlob, blobToBase64 } from '../src/base64.js';
import { providers } from '../src/providers/index.js';
import {
  canEditArt, generateImages, generateRoute, onSocketMessage, parseUploadRequest, uploadImage, uploadRoute,
} from '../src/relay.js';
import { stubWebp } from './stub-webp.js';

const KEY = 'sk-super-secret-key';
const png = new Blob(['img'], { type: 'image/png' });
const image = { type: 'image/png', base64: btoa('img') };
const payload = { actorId: 'a1', n: 4, prompt: 'goblin', refs: [image], transparent: true };

const users = {
  gm: { id: 'gm', isGM: true, can: () => true },
  owner: { id: 'owner', isGM: false, can: () => false },
  other: { id: 'other', isGM: false, can: () => false },
};
const actor = { id: 'a1', name: 'Goblin', testUserPermission: (user, level) => level === 'OWNER' && user.id === 'owner' };

/** Stubs one client logged in as `self`, recording everything it emits, uploads and asks the provider for. */
function stubClient(t, self, { activeGM = users.gm, generate = async () => [png] } = {}) {
  const calls = { sent: [], generated: [], uploads: [], notices: [] };
  globalThis.game = {
    user: users[self],
    users: { activeGM, get: (id) => users[id] },
    actors: new Map([['a1', actor]]),
    world: { id: 'w' },
    settings: { get: (module, key) => (key === 'provider' ? 'stub' : KEY) },
    i18n: { localize: (key) => key, format: (key) => key },
    socket: { emit: (name, message) => calls.sent.push(structuredClone(message)) },
  };
  globalThis.ui = { notifications: { error: (text) => calls.notices.push(text) } };
  const picker = {
    createDirectory: async () => {},
    upload: async (source, path, file) => {
      calls.uploads.push(file.name);
      return { path: `${path}/${file.name}` };
    },
  };
  globalThis.foundry = { applications: { apps: { FilePicker: { implementation: picker } } } };
  providers.stub = {
    capabilities: { maxRefs: 1, transparent: true },
    generate: async (request) => {
      calls.generated.push(request);
      return generate(request);
    },
  };
  t.after(() => delete providers.stub);
  t.mock.method(console, 'error', () => {});
  return calls;
}

const request = (action, data) => ({ type: 'request', id: 'r1', to: 'gm', action, payload: data });

test('picks the route from the user\'s role and permissions', () => {
  assert.equal(generateRoute(users.gm), 'local');
  assert.equal(generateRoute(users.owner), 'relay');
  assert.equal(uploadRoute(users.gm), 'local');
  assert.equal(uploadRoute(users.owner), 'relay');
  assert.equal(uploadRoute({ isGM: false, can: (name) => name === 'FILES_UPLOAD' }), 'local');
  assert.equal(canEditArt(actor, users.owner), true);
  assert.equal(canEditArt(actor, users.other), false);
  assert.equal(canEditArt(undefined, users.owner), false);
});

test('converts blobs to base64 and back', async () => {
  const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => index % 256);
  const blob = base64ToBlob(await blobToBase64(new Blob([bytes])), 'image/webp');
  assert.equal(blob.type, 'image/webp');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
});

test('the GM generates for an owner and answers only them, choosing the size', async (t) => {
  const calls = stubClient(t, 'gm');
  await onSocketMessage(request('generate', { ...payload, n: 3, size: 4096 }), 'owner');

  assert.deepEqual(calls.sent, [{ type: 'response', id: 'r1', to: 'owner', result: [image] }]);
  const [{ n, size, refs, prompt, transparent }] = calls.generated;
  assert.deepEqual({ n, size, prompt, transparent }, { n: 3, size: 1024, prompt: 'goblin', transparent: true });
  assert.ok(refs[0] instanceof Blob);
});

test('rejects non-owners by the sender Foundry reports, whatever the payload claims', async (t) => {
  const calls = stubClient(t, 'gm');
  const forged = { ...payload, userId: 'owner', image };
  for (const action of ['generate', 'upload']) await onSocketMessage(request(action, forged), 'other');

  assert.deepEqual(calls.sent.map((reply) => reply.error), ['NPCTOKEN.Error.NotOwner', 'NPCTOKEN.Error.NotOwner']);
  assert.deepEqual([calls.generated, calls.uploads], [[], []]);
});

test('art with no actor yet needs ACTOR_CREATE, judged on the sender Foundry reports', async (t) => {
  const calls = stubClient(t, 'gm');
  const creator = { id: 'creator', isGM: false, can: (name) => name === 'ACTOR_CREATE' };
  game.users.get = (id) => ({ ...users, creator })[id];
  const unowned = { n: 2, prompt: 'goblin', refs: [image], transparent: true };

  await onSocketMessage(request('generate', unowned), 'creator');
  assert.deepEqual(calls.sent[0].result, [image]);

  await onSocketMessage(request('generate', { ...unowned, userId: 'creator' }), 'other');
  await onSocketMessage(request('upload', { image }), 'creator');
  await onSocketMessage(request('generate', { ...unowned, actorId: 'missing' }), 'creator');
  assert.deepEqual(calls.sent.slice(1).map((reply) => reply.error),
    ['NPCTOKEN.Error.CannotCreate', 'NPCTOKEN.Error.NotOwner', 'NPCTOKEN.Error.NotOwner']);
  assert.deepEqual([calls.generated.length, calls.uploads], [1, []]);
});

test('token-only art needs TOKEN_CREATE, not ACTOR_CREATE or ownership', async (t) => {
  const calls = stubClient(t, 'gm');
  const placer = { id: 'placer', isGM: false, can: (name) => name === 'TOKEN_CREATE' };
  game.users.get = (id) => ({ ...users, placer })[id];
  const tokenOnly = { tokenOnly: true, n: 2, prompt: 'goblin', refs: [image], transparent: true };

  await onSocketMessage(request('generate', tokenOnly), 'placer');
  await onSocketMessage(request('upload', { tokenOnly: true, image }), 'placer');
  assert.deepEqual(calls.sent[0].result, [image]);
  assert.match(calls.sent[1].result, /^worlds\/w\/token-art\/token-\d+\.png$/);

  await onSocketMessage(request('generate', tokenOnly), 'other');
  await onSocketMessage(request('generate', { ...tokenOnly, tokenOnly: 'yes' }), 'placer');
  assert.deepEqual(calls.sent.slice(2).map((reply) => reply.error),
    ['NPCTOKEN.Error.CannotCreateToken', 'NPCTOKEN.Error.CannotCreate']);
  assert.deepEqual([calls.generated.length, calls.uploads.length], [1, 1]);
});

test('ignores messages without exactly one server sender id, and players never handle requests', async (t) => {
  const calls = stubClient(t, 'gm');
  await onSocketMessage(request('generate', payload));
  await onSocketMessage(request('generate', payload), 'owner', 'other');
  await onSocketMessage(request('generate', payload), 'nobody');
  await onSocketMessage(null, 'owner');
  game.user = users.other;
  await onSocketMessage({ ...request('generate', payload), to: 'other' }, 'owner');
  assert.deepEqual([calls.sent, calls.generated], [[], []]);
});

test('rejects bad payloads without calling the provider or uploading', async (t) => {
  const calls = stubClient(t, 'gm');
  const svg = { type: 'image/svg+xml', base64: btoa('<svg/>') };
  const bad = [
    ['generate', { ...payload, prompt: '  ' }],
    ['generate', { ...payload, n: 5 }],
    ['generate', { ...payload, n: 0 }],
    ['generate', { ...payload, n: 1.5 }],
    ['generate', { ...payload, prompt: 'x'.repeat(4001) }],
    ['generate', { ...payload, prompt: 5 }],
    ['generate', { ...payload, transparent: 'yes' }],
    ['generate', { ...payload, refs: [image, image] }],
    ['generate', { ...payload, refs: [svg] }],
    ['generate', { ...payload, refs: [{ type: 'image/png', base64: '!!!' }] }],
    ['upload', { actorId: 'a1' }],
    ['upload', { actorId: 'a1', image: svg }],
    ['upload', { actorId: 'a1', image: { type: 'text/html', base64: btoa('<p>') } }],
    ['constructor', payload],
  ];
  for (const [action, data] of bad) await onSocketMessage(request(action, data), 'owner');

  assert.deepEqual(calls.sent.map((reply) => reply.error), bad.map(() => 'NPCTOKEN.Error.BadRequest'));
  assert.deepEqual([calls.generated, calls.uploads], [[], []]);
  assert.equal(parseUploadRequest({ image: svg }, providers.fake).type, 'image/svg+xml');
});

test('the GM uploads an owner\'s pick into the token-art folder', async (t) => {
  const calls = stubClient(t, 'gm');
  await onSocketMessage(request('upload', { actorId: 'a1', image }), 'owner');
  assert.match(calls.sent[0].result, /^worlds\/w\/token-art\/goblin-\d+\.png$/);
});

test('provider errors stay on the GM, so nothing sent ever contains the key', async (t) => {
  const calls = stubClient(t, 'gm', {
    generate: async () => {
      throw new Error(`Incorrect API key provided: ${KEY}`);
    },
  });
  await onSocketMessage(request('generate', payload), 'owner');
  assert.equal(calls.sent[0].error, 'NPCTOKEN.Error.GMFailed');
  assert.equal(calls.notices.length, 1);
  assert.ok(!JSON.stringify(calls.sent).includes(KEY));
});

test('a player relays through the active GM and accepts only that GM\'s reply', async (t) => {
  const calls = stubClient(t, 'owner');
  const images = generateImages({ actorId: 'a1', n: 4, prompt: 'goblin', refs: [png], transparent: true });
  while (!calls.sent.length) await new Promise(setImmediate);
  const [sent] = calls.sent;
  assert.deepEqual(sent, { type: 'request', id: sent.id, to: 'gm', action: 'generate', payload });
  assert.ok(!JSON.stringify(calls.sent).includes(KEY));

  const reply = { type: 'response', id: sent.id, to: 'owner' };
  await onSocketMessage({ ...reply, result: [] }, 'other');
  await onSocketMessage({ ...reply, result: [image] }, 'gm');
  assert.equal((await images)[0].type, 'image/png');
  assert.deepEqual(calls.generated, []);

  stubWebp();
  const path = uploadImage(actor, png);
  while (calls.sent.length < 2) await new Promise(setImmediate);
  assert.equal(calls.sent[1].action, 'upload');
  assert.equal(calls.sent[1].payload.image.type, 'image/webp');
  await onSocketMessage({ ...reply, id: calls.sent[1].id, error: 'NPCTOKEN.Error.NotOwner' }, 'gm');
  await assert.rejects(path, /NotOwner/);
  assert.deepEqual(calls.uploads, []);
});

test('a player is told when no GM is online or the GM stays silent', async (t) => {
  const calls = stubClient(t, 'owner', { activeGM: null });
  const ask = () => generateImages({ actorId: 'a1', prompt: 'goblin', refs: [], transparent: false });
  await assert.rejects(ask(), /NoGM/);
  assert.deepEqual(calls.sent, []);

  game.users.activeGM = users.gm;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const timedOut = assert.rejects(ask(), /Timeout/);
  while (!calls.sent.length) await new Promise(setImmediate);
  t.mock.timers.tick(5 * 60_000);
  await timedOut;
});
