import { storeImage } from './art.js';
import { base64ToBlob, blobToBase64 } from './base64.js';
import { MODULE_ID } from './constants.js';
import { getActiveProvider, providers } from './providers/index.js';
import { refLimit, sortRefs } from './refs.js';
import { toWebp } from './webp.js';

export const SOCKET_NAME = `module.${MODULE_ID}`;
const IMAGE_SIZE = 1024;
export const MAX_IMAGES = 4;
export const MAX_PROMPT_LENGTH = 4000;
const TIMEOUTS = { generate: 5 * 60_000, upload: 60_000 };

/**
 * An image as sent over the socket.
 * @typedef {{ type: string, base64: string }} EncodedImage `type` is a MIME type.
 */

const pending = new Map();
// Names the file when there is no actor to name it after.
const TOKEN_ONLY_OWNER = { name: 'token', id: 'token' };

/**
 * Only a GM's browser holds the API key, so everyone else goes through one.
 * @param {User} user
 * @returns {'local'|'relay'}
 */
export const generateRoute = (user) => (user.isGM ? 'local' : 'relay');

/**
 * Users who may not upload files go through the GM.
 * @param {User} user
 * @returns {'local'|'relay'}
 */
export const uploadRoute = (user) => (user.isGM || user.can('FILES_UPLOAD') ? 'local' : 'relay');

/**
 * Whether the user may generate and upload art for this actor.
 * @param {Actor|undefined} actor
 * @param {User|undefined} user
 * @returns {boolean}
 */
export const canEditArt = (actor, user) => Boolean(actor && user && actor.testUserPermission(user, 'OWNER'));

/**
 * An error whose text may reach a player. It holds a translation key only: provider messages can quote part of the API key.
 * @param {string} key
 * @returns {Error & { key: string }}
 */
const relayError = (key) => Object.assign(new Error(key), { key });

/**
 * The blob in a form the socket can carry.
 * @param {Blob} blob
 * @returns {Promise<EncodedImage>}
 */
async function encodeImage(blob) {
  return { type: blob.type, base64: await blobToBase64(blob) };
}

/**
 * Reverses `encodeImage`. Throws a relay error if the image is malformed, since it may come from a player.
 * @param {EncodedImage} image
 * @returns {Blob}
 */
function decodeImage(image) {
  if (typeof image?.type !== 'string' || typeof image.base64 !== 'string') throw relayError('NPCTOKEN.Error.BadRequest');
  try {
    return base64ToBlob(image.base64, image.type);
  } catch {
    throw relayError('NPCTOKEN.Error.BadRequest');
  }
}

/**
 * Turns a player's generate payload into provider arguments, or throws. The count is capped and the size is never theirs to choose.
 * @param {Record<string, any>} payload Untrusted.
 * @param {import('./providers/index.js').Provider['capabilities']} capabilities
 * @returns {import('./providers/index.js').GenerateRequest}
 */
export function parseGenerateRequest({ prompt, n, refs, transparent }, capabilities) {
  const isValid = Number.isInteger(n) && n >= 1 && n <= MAX_IMAGES
    && typeof prompt === 'string' && prompt.trim() && prompt.length <= MAX_PROMPT_LENGTH
    && typeof transparent === 'boolean'
    && Array.isArray(refs) && refs.length <= refLimit(capabilities.maxRefs);
  if (!isValid) throw relayError('NPCTOKEN.Error.BadRequest');

  const blobs = refs.map(decodeImage);
  if (sortRefs(blobs, 0, blobs.length).rejected) throw relayError('NPCTOKEN.Error.BadRequest');
  return { n, size: IMAGE_SIZE, prompt, refs: blobs, transparent: transparent && Boolean(capabilities.transparent) };
}

/**
 * Turns a player's upload payload into a Blob safe to store, or throws.
 * @param {Record<string, any>} payload Untrusted.
 * @param {import('./providers/index.js').Provider} provider The active provider.
 * @returns {Blob}
 */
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
    return storeImage(actor ?? TOKEN_ONLY_OWNER, parseUploadRequest(payload, getActiveProvider()));
  },
};

/**
 * Runs a player's request on the GM's client. Failures are returned, not thrown.
 * @param {{ action: 'generate'|'upload', payload: Record<string, any> }} message Untrusted: it comes straight from the player.
 * @param {User} user The sender Foundry reports, never payload data.
 * @returns {Promise<{ result: unknown }|{ error: string }>} `error` is a translation key.
 */
export async function handleRequest({ action, payload }, user) {
  try {
    if (!Object.hasOwn(handlers, action)) throw relayError('NPCTOKEN.Error.BadRequest');
    const hasNoActor = Boolean(payload) && payload.actorId === undefined;
    // A token without an actor has nothing to own, so it takes the permission to create tokens.
    const isTokenOnly = hasNoActor && payload.tokenOnly === true;
    if (isTokenOnly && !user.can('TOKEN_CREATE')) throw relayError('NPCTOKEN.Error.CannotCreateToken');
    // Art for an actor that does not exist yet has nothing to own, so it takes the permission to create one.
    const isNewActor = !isTokenOnly && hasNoActor && action === 'generate';
    if (isNewActor && !user.can('ACTOR_CREATE')) throw relayError('NPCTOKEN.Error.CannotCreate');
    const actor = game.actors.get(payload?.actorId);
    if (!isTokenOnly && !isNewActor && !canEditArt(actor, user)) throw relayError('NPCTOKEN.Error.NotOwner');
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
/**
 * Sends a request to the active GM's client and waits for the reply. Rejects if no GM is online or none answers in time.
 * @param {'generate'|'upload'} action
 * @param {Record<string, any>} payload
 * @returns {Promise<any>} Whatever the action's handler returned.
 */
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

/**
 * Generates images: straight from the provider for a GM, through the active GM for a player.
 * @param {object} request
 * @param {string} [request.actorId] Left out when the actor is yet to be created.
 * @param {boolean} [request.tokenOnly] Whether the art is for a token with no actor.
 * @param {number} request.n
 * @param {string} request.prompt
 * @param {Blob[]} request.refs
 * @param {boolean} request.transparent
 * @returns {Promise<Blob[]>}
 */
export async function generateImages({ actorId, tokenOnly, n, prompt, refs, transparent }) {
  if (generateRoute(game.user) === 'local') {
    return getActiveProvider().generate({ n, size: IMAGE_SIZE, prompt, refs, transparent });
  }
  const ids = tokenOnly ? { tokenOnly } : { actorId };
  const images = await askGM('generate', { ...ids, n, prompt, transparent, refs: await Promise.all(refs.map(encodeImage)) });
  return images.map(decodeImage);
}

/**
 * Stores the image, asking the active GM if this user may not upload.
 * @param {Actor} actor
 * @param {Blob} blob
 * @returns {Promise<string>} The path of the stored image.
 */
export async function uploadImage(actor, blob) {
  const webp = await toWebp(blob);
  if (uploadRoute(game.user) === 'local') return storeImage(actor, webp);
  return askGM('upload', { actorId: actor.id, image: await encodeImage(webp) });
}

/**
 * Stores art for a token with no actor, asking the active GM if this user may not upload.
 * @param {string} name
 * @param {Blob} blob
 * @returns {Promise<string>} The path of the stored image.
 */
export async function uploadTokenImage(name, blob) {
  const webp = await toWebp(blob);
  if (uploadRoute(game.user) === 'local') return storeImage({ name, id: 'token' }, webp);
  return askGM('upload', { tokenOnly: true, image: await encodeImage(webp) });
}
