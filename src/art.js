import { isV14, MODULE_ID } from './constants.js';

const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

/**
 * What an image is applied to.
 * @typedef {object} ArtTargets
 * @property {boolean} [portrait]
 * @property {boolean} [prototype] The prototype token.
 * @property {Scene} [scene] The scene `tokens` are on. Needed only when there are any.
 * @property {TokenDocument[]} tokens Placed tokens.
 */

/**
 * The art an actor had before the last change. Only the targets that were changed are present.
 * @typedef {object} ArtSnapshot
 * @property {string} [img]
 * @property {string} [prototype]
 * @property {Record<string, Record<string, string>>} [tokens] Image path by token id, by scene id.
 */

/**
 * Where generated art is stored, relative to Foundry's data folder.
 * @param {string} worldId
 * @returns {string}
 */
export const tokenArtFolder = (worldId) => `worlds/${worldId}/token-art`;

/**
 * A filename from the actor's name. The timestamp keeps new art from overwriting old.
 * @param {{ name: string, id: string }} actor
 * @param {string} mimeType
 * @param {number} timestamp
 * @returns {string}
 */
export function artFilename({ name, id }, mimeType, timestamp) {
  const slug = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // Names in non-Latin scripts leave no slug, so fall back to the actor id.
  return `${slug || id}-${timestamp}.${EXTENSIONS[mimeType] ?? 'png'}`;
}

const PREVIOUS = 'previous';

/**
 * Update data that replaces the saved art. v14 deprecates the "==key" and "-=key" syntax, and v13 has no operators to use instead.
 * @param {ArtSnapshot} snapshot
 */
const replacePrevious = (snapshot) => (isV14()
  ? { [`flags.${MODULE_ID}.${PREVIOUS}`]: foundry.data.operators.ForcedReplacement.create(snapshot) }
  : { [`flags.${MODULE_ID}.==${PREVIOUS}`]: snapshot });

/** Update data that deletes the saved art. */
const clearPrevious = () => (isV14()
  ? { [`flags.${MODULE_ID}.${PREVIOUS}`]: foundry.data.operators.ForcedDeletion.create() }
  : { [`flags.${MODULE_ID}.-=${PREVIOUS}`]: null });

/**
 * The actor's tokens on the scene, linked or not.
 * @param {Scene|null} scene
 * @param {Actor} actor
 * @returns {TokenDocument[]}
 */
export const sceneTokens = (scene, actor) => scene?.tokens.filter((token) => token.actorId === actor.id) ?? [];

/**
 * Update data that puts the image on the actor's portrait and prototype token, whichever are targets.
 * @param {string} path
 * @param {Partial<ArtTargets>} targets
 */
export const artUpdate = (path, { portrait, prototype }) => ({
  ...(portrait && { img: path }),
  ...(prototype && { 'prototypeToken.texture.src': path }),
});

/**
 * @param {ArtTargets} targets
 * @returns {boolean}
 */
export const hasTargets = ({ portrait, prototype, tokens }) => Boolean(portrait || prototype || tokens.length);

/**
 * Update data that puts the image on placed tokens.
 * @param {string} path
 * @param {TokenDocument[]} tokens
 */
export const tokenUpdates = (path, tokens) => tokens.map(({ id }) => ({ _id: id, 'texture.src': path }));

/**
 * The current art of everything about to change, to be saved for `revertArt`.
 * @param {Actor} actor
 * @param {ArtTargets} targets
 * @returns {ArtSnapshot}
 */
export function artSnapshot(actor, { portrait, prototype, scene, tokens }) {
  const sources = Object.fromEntries(tokens.map((token) => [token.id, token.texture.src]));
  return {
    ...(portrait && { img: actor.img }),
    ...(prototype && { prototype: actor.prototypeToken.texture.src }),
    ...(tokens.length && { tokens: { [scene.id]: sources } }),
  };
}

/**
 * The updates that undo a change, skipping scenes and tokens that no longer exist.
 * @param {ArtSnapshot} snapshot
 * @param {Collection<string, Scene>} scenes
 * @returns {{ actor: object, scenes: { scene: Scene, updates: object[] }[] }}
 */
export function revertPayloads({ img, prototype, tokens = {} }, scenes) {
  const actor = {
    ...(img !== undefined && { img }),
    ...(prototype !== undefined && { 'prototypeToken.texture.src': prototype }),
    ...clearPrevious(),
  };
  // Updating a missing id throws.
  const sceneUpdates = Object.entries(tokens).map(([sceneId, sources]) => {
    const scene = scenes.get(sceneId);
    const updates = Object.entries(sources)
      .filter(([id]) => scene?.tokens.has(id))
      .map(([id, src]) => ({ _id: id, 'texture.src': src }));
    return { scene, updates };
  });
  return { actor, scenes: sceneUpdates.filter(({ updates }) => updates.length) };
}

/**
 * The art saved by the last `applyArt`, if any.
 * @param {Actor} actor
 * @returns {ArtSnapshot|undefined}
 */
export const previousArt = (actor) => actor.getFlag(MODULE_ID, PREVIOUS);

/**
 * Creates the folder unless it already exists.
 * @param {typeof FilePicker} picker
 * @param {string} folder
 */
async function ensureFolder(picker, folder) {
  try {
    await picker.createDirectory('data', folder);
  } catch (error) {
    if (!/EEXIST|already exists/i.test(error?.message ?? error)) throw error;
  }
}

/**
 * Uploads the image to the token-art folder with this user's permissions.
 * @param {{ name: string, id: string }} actor Only used to name the file, so it need not be a real actor.
 * @param {Blob} blob
 * @returns {Promise<string>} The path of the stored image.
 */
export async function storeImage(actor, blob) {
  const picker = foundry.applications.apps.FilePicker.implementation;
  const folder = tokenArtFolder(game.world.id);
  await ensureFolder(picker, folder);

  const file = new File([blob], artFilename(actor, blob.type, Date.now()), { type: blob.type });
  const response = await picker.upload('data', folder, file, {}, { notify: false });
  // upload() reports some failures by returning nothing instead of throwing.
  if (!response?.path) throw new Error(game.i18n.localize('NPCTOKEN.Error.Upload'));
  return response.path;
}

/**
 * Uploads the image and applies it to the targets, keeping the old art for `revertArt`.
 * @param {Actor} actor
 * @param {Blob} blob
 * @param {ArtTargets} targets
 * @param {(actor: Actor, blob: Blob) => Promise<string>} [upload] Stores the image and returns its path.
 */
export async function applyArt(actor, blob, targets, upload = storeImage) {
  const { scene, tokens } = targets;
  const path = await upload(actor, blob);

  // The snapshot is saved before any token changes, so a partial failure can still be reverted.
  // The old flag is replaced; a plain update would merge into it.
  await actor.update({
    ...artUpdate(path, targets),
    ...replacePrevious(artSnapshot(actor, targets)),
  });
  if (tokens.length) await scene.updateEmbeddedDocuments('Token', tokenUpdates(path, tokens));
}

/**
 * Restores the art from before the last `applyArt`. Does nothing if there is none.
 * @param {Actor} actor
 */
export async function revertArt(actor) {
  const previous = previousArt(actor);
  if (!previous) return;
  const payloads = revertPayloads(previous, game.scenes);
  // Tokens first: the flag is only cleared once everything else has been restored.
  for (const { scene, updates } of payloads.scenes) await scene.updateEmbeddedDocuments('Token', updates);
  await actor.update(payloads.actor);
}
