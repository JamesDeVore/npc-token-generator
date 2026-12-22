import { storeImage } from './art.js';
import { base64ToBlob, blobToBase64 } from './base64.js';
import { MODULE_ID } from './constants.js';
import { getActiveProvider, providers } from './providers/index.js';
import { refLimit, sortRefs } from './refs.js';

export const SOCKET_NAME = `module.${MODULE_ID}`;
const IMAGE_OPTIONS = { n: 4, size: 1024 };
const MAX_PROMPT_LENGTH = 4000;
const TIMEOUTS = { generate: 5 * 60_000, upload: 60_000 };

const pending = new Map();

export const generateRoute = (user) => (user.isGM ? 'local' : 'relay');

export const uploadRoute = (user) => (user.isGM || user.can('FILES_UPLOAD') ? 'local' : 'relay');

/** Whether the user may generate and upload art for this actor. */
export const canEditArt = (actor, user) => Boolean(actor && user && actor.testUserPermission(user, 'OWNER'));

// Errors that reach a player are translation keys only: provider messages can quote part of the API key.
const relayError = (key) => Object.assign(new Error(key), { key });

async function encodeImage(blob) {
  return { type: blob.type, base64: await blobToBase64(blob) };
}

function decodeImage(image) {
  if (typeof image?.type !== 'string' || typeof image.base64 !== 'string') throw relayError('NPCTOKEN.Error.BadRequest');
  try {
    return base64ToBlob(image.base64, image.type);
  } catch {
    throw relayError('NPCTOKEN.Error.BadRequest');
  }
}

/** Turns a player's generate payload into provider arguments, or throws. Count and size are never theirs to choose. */
export function parseGenerateRequest({ prompt, refs, transparent }, capabilities) {
  const isValid = typeof prompt === 'string' && prompt.trim() && prompt.length <= MAX_PROMPT_LENGTH
    && typeof transparent === 'boolean'
    && Array.isArray(refs) && refs.length <= refLimit(capabilities.maxRefs);
  if (!isValid) throw relayError('NPCTOKEN.Error.BadRequest');

  const blobs = refs.map(decodeImage);
  if (sortRefs(blobs, 0, blobs.length).rejected) throw relayError('NPCTOKEN.Error.BadRequest');
  return { ...IMAGE_OPTIONS, prompt, refs: blobs, transparent: transparent && Boolean(capabilities.transparent) };
}

/** Turns a player's upload payload into a Blob safe to store, or throws. */
export function parseUploadRequest({ image }, provider) {
  const blob = decodeImage(image);
  // SVG can carry script that would run as whoever opens it, so only the testing provider may use it.
  if (blob.type === 'image/svg+xml' && provider === providers.fake) return blob;
  if (!sortRefs([blob], 0, 1).accepted.length) throw relayError('NPCTOKEN.Error.BadRequest');
  return blob;
}

const handlers = {
  async generate(actor, payload) {
    const provider = getActiveProvider();
    const blobs = await provider.generate(parseGenerateRequest(payload, provider.capabilities));
    return Promise.all(blobs.map(encodeImage));
  },
  async upload(actor, payload) {
    return storeImage(actor, parseUploadRequest(payload, getActiveProvider()));
  },
};

/** Runs a player's request on the GM's client. `user` must be the sender Foundry reports, never payload data. */
export async function handleRequest({ action, payload }, user) {
  try {
    if (!Object.hasOwn(handlers, action)) throw relayError('NPCTOKEN.Error.BadRequest');
    // Art for an actor that does not exist yet has nothing to own, so it takes the permission to create one.
    const isNewActor = action === 'generate' && Boolean(payload) && payload.actorId === undefined;
    if (isNewActor && !user.can('ACTOR_CREATE')) throw relayError('NPCTOKEN.Error.CannotCreate');
    const actor = game.actors.get(payload?.actorId);
    if (!isNewActor && !canEditArt(actor, user)) throw relayError('NPCTOKEN.Error.NotOwner');
    return { result: await handlers[action](actor, payload) };
  } catch (error) {
    console.error(`${MODULE_ID} |`, error);
    if (error.key) return { error: error.key };
    ui.notifications.error(game.i18n.format('NPCTOKEN.Error.Failed', { message: error.message }));
    return { error: 'NPCTOKEN.Error.GMFailed' };
  }
}

/**
 * Socket listener. Foundry's server passes the sender's user id after the message; any other argument
 * count is dropped, so a client cannot slip in its own id.
 */
export async function onSocketMessage(...args) {
  const [message, senderId] = args;
  if (args.length !== 2 || message?.to !== game.user.id) return;

  if (message.type === 'response') {
    const request = pending.get(message.id);
    if (request?.gmId !== senderId) return;
    return request.settle(message);
  }

  const user = game.users.get(senderId);
  if (message.type !== 'request' || !game.user.isGM || !user) return;
  const response = await handleRequest(message, user);
  game.socket.emit(SOCKET_NAME, { ...response, type: 'response', id: message.id, to: senderId });
}

// shortcut: one message per request and reply, broadcast to every client. Chunk it if large images drop the socket.
function askGM(action, payload) {
  const gm = game.users.activeGM;
  if (!gm) throw new Error(game.i18n.localize('NPCTOKEN.Error.NoGM'));

  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const settle = ({ result, error }) => {
      clearTimeout(timer);
      pending.delete(id);
      if (error) return reject(new Error(game.i18n.localize(error)));
      resolve(result);
    };
    const timer = setTimeout(() => settle({ error: 'NPCTOKEN.Error.Timeout' }), TIMEOUTS[action]);
    pending.set(id, { gmId: gm.id, settle });
    game.socket.emit(SOCKET_NAME, { type: 'request', id, to: gm.id, action, payload });
  });
}

/** Four images for the actor (no actorId when it is yet to be created): straight from the provider for a GM, through the active GM for a player. */
export async function generateImages({ actorId, prompt, refs, transparent }) {
  if (generateRoute(game.user) === 'local') {
    return getActiveProvider().generate({ ...IMAGE_OPTIONS, prompt, refs, transparent });
  }
  const images = await askGM('generate', { actorId, prompt, transparent, refs: await Promise.all(refs.map(encodeImage)) });
  return images.map(decodeImage);
}

/** Stores the image and returns its path, asking the active GM if this user may not upload. */
export async function uploadImage(actor, blob) {
  if (uploadRoute(game.user) === 'local') return storeImage(actor, blob);
  return askGM('upload', { actorId: actor.id, image: await encodeImage(blob) });
}
