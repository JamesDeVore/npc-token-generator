const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

export const tokenArtFolder = (worldId) => `worlds/${worldId}/token-art`;

export function artFilename({ name, id }, mimeType, timestamp) {
  const slug = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // Names in non-Latin scripts leave no slug, so fall back to the actor id.
  return `${slug || id}-${timestamp}.${EXTENSIONS[mimeType] ?? 'png'}`;
}

export const artUpdate = (path) => ({ img: path, 'prototypeToken.texture.src': path });

async function ensureFolder(picker, folder) {
  try {
    await picker.createDirectory('data', folder);
  } catch (error) {
    if (!/EEXIST|already exists/i.test(error?.message ?? error)) throw error;
  }
}

/** Uploads the picked image, then points the actor portrait and prototype token at it. */
export async function applyArt(actor, blob) {
  const picker = foundry.applications.apps.FilePicker.implementation;
  const folder = tokenArtFolder(game.world.id);
  await ensureFolder(picker, folder);

  const file = new File([blob], artFilename(actor, blob.type, Date.now()), { type: blob.type });
  const response = await picker.upload('data', folder, file, {}, { notify: false });
  // upload() reports some failures by returning nothing instead of throwing.
  if (!response?.path) throw new Error(game.i18n.localize('NPCTOKEN.Error.Upload'));

  await actor.update(artUpdate(response.path));
}
