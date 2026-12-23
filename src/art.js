import { isV14, MODULE_ID } from './constants.js';

const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

export const tokenArtFolder = (worldId) => `worlds/${worldId}/token-art`;

export function artFilename({ name, id }, mimeType, timestamp) {
  const slug = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // Names in non-Latin scripts leave no slug, so fall back to the actor id.
  return `${slug || id}-${timestamp}.${EXTENSIONS[mimeType] ?? 'png'}`;
}

const PREVIOUS = 'previous';

// v14 deprecates the "==key" and "-=key" update syntax, and v13 has no operators to use instead.
const replacePrevious = (snapshot) => (isV14()
  ? { [`flags.${MODULE_ID}.${PREVIOUS}`]: foundry.data.operators.ForcedReplacement.create(snapshot) }
  : { [`flags.${MODULE_ID}.==${PREVIOUS}`]: snapshot });

const clearPrevious = () => (isV14()
  ? { [`flags.${MODULE_ID}.${PREVIOUS}`]: foundry.data.operators.ForcedDeletion.create() }
  : { [`flags.${MODULE_ID}.-=${PREVIOUS}`]: null });

export const sceneTokens = (scene, actor) => scene?.tokens.filter((token) => token.actorId === actor.id) ?? [];

export const artUpdate = (path, { portrait, prototype }) => ({
  ...(portrait && { img: path }),
  ...(prototype && { 'prototypeToken.texture.src': path }),
});

export const hasTargets = ({ portrait, prototype, tokens }) => Boolean(portrait || prototype || tokens.length);

export const tokenUpdates = (path, tokens) => tokens.map(({ id }) => ({ _id: id, 'texture.src': path }));

export function artSnapshot(actor, { portrait, prototype, scene, tokens }) {
  const sources = Object.fromEntries(tokens.map((token) => [token.id, token.texture.src]));
  return {
    ...(portrait && { img: actor.img }),
    ...(prototype && { prototype: actor.prototypeToken.texture.src }),
    ...(tokens.length && { tokens: { [scene.id]: sources } }),
  };
}

export function revertPayloads({ img, prototype, tokens = {} }, scenes) {
  const actor = {
    ...(img !== undefined && { img }),
    ...(prototype !== undefined && { 'prototypeToken.texture.src': prototype }),
    ...clearPrevious(),
  };
  // Scenes and tokens may have been deleted since, and updating a missing id throws.
  const sceneUpdates = Object.entries(tokens).map(([sceneId, sources]) => {
    const scene = scenes.get(sceneId);
    const updates = Object.entries(sources)
      .filter(([id]) => scene?.tokens.has(id))
      .map(([id, src]) => ({ _id: id, 'texture.src': src }));
    return { scene, updates };
  });
  return { actor, scenes: sceneUpdates.filter(({ updates }) => updates.length) };
}

export const previousArt = (actor) => actor.getFlag(MODULE_ID, PREVIOUS);

async function ensureFolder(picker, folder) {
  try {
    await picker.createDirectory('data', folder);
  } catch (error) {
    if (!/EEXIST|already exists/i.test(error?.message ?? error)) throw error;
  }
}

/** Uploads the image to the token-art folder with this user's permissions and returns its path. */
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

/** Uploads the image and applies it to the targets. */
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

export async function revertArt(actor) {
  const previous = previousArt(actor);
  if (!previous) return;
  const payloads = revertPayloads(previous, game.scenes);
  // Tokens first: the flag is only cleared once everything else has been restored.
  for (const { scene, updates } of payloads.scenes) await scene.updateEmbeddedDocuments('Token', updates);
  await actor.update(payloads.actor);
}
