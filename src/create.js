import { artUpdate } from './art.js';
import { MODULE_ID } from './constants.js';

/**
 * Options for the actor type menu. 'base' is Foundry's placeholder type, not one to create.
 * @param {string[]} types
 * @param {Record<string, string>} labels Translation keys by type. Some systems leave types out.
 * @param {(key: string) => string} localize
 * @returns {{ type: string, label: string }[]}
 */
export const actorTypeChoices = (types, labels, localize) => types
  .filter((type) => type !== 'base')
  .map((type) => ({ type, label: labels[type] ? localize(labels[type]) : type }));

/**
 * Top-left corner that centres a token of this grid size on the given point.
 * @param {{ x: number, y: number }} centre
 * @param {{ width: number, height: number }} size In grid spaces.
 * @param {{ sizeX: number, sizeY: number }} grid Pixels per grid space.
 * @returns {{ x: number, y: number }}
 */
export const centredTokenPosition = (centre, { width, height }, { sizeX, sizeY }) => ({
  x: centre.x - (width * sizeX) / 2,
  y: centre.y - (height * sizeY) / 2,
});

/**
 * Creates a bare actor wearing the image. The actor is deleted again if the art cannot be applied.
 * @param {{ name: string, type: string }} data
 * @param {Blob} blob
 * @param {(actor: Actor, blob: Blob) => Promise<string>} upload Stores the image and returns its path.
 * @returns {Promise<Actor>}
 */
export async function createActorWithArt({ name, type }, blob, upload) {
  const actor = await Actor.implementation.create({ name, type });
  if (!actor) throw new Error(game.i18n.localize('NPCTOKEN.Error.NotCreated'));
  try {
    const path = await upload(actor, blob);
    await actor.update(artUpdate(path, { portrait: true, prototype: true }));
  } catch (error) {
    // Players may not be allowed to delete actors, so say what was left behind.
    await actor.delete().catch((deleteError) => {
      console.error(`${MODULE_ID} |`, deleteError);
      ui.notifications.warn(game.i18n.format('NPCTOKEN.Error.Leftover', { name }));
    });
    throw error;
  }
  return actor;
}

/**
 * Top-left corner, snapped to the grid, for a token of this size in the middle of the current view.
 * @param {{ width: number, height: number }} size In grid spaces.
 * @returns {{ x: number, y: number }}
 */
function viewCentreCorner(size) {
  // The stage pivot is the scene point at the centre of the view.
  const corner = centredTokenPosition(canvas.stage.pivot, size, canvas.grid);
  return canvas.grid.getSnappedPoint(corner, { mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_VERTEX });
}

/**
 * Token data for the level being viewed. v14 puts a token on the default level unless told otherwise; v13 has no levels.
 * @returns {{ level?: string, elevation?: number }}
 */
const viewedLevel = () => (canvas.level
  ? { level: canvas.level.id, elevation: canvas.level.elevation.base }
  : {});

/**
 * Puts the actor's token in the middle of the current view, or warns if this user may not create tokens.
 * @param {Actor} actor
 */
export async function placeToken(actor) {
  if (!game.user.can('TOKEN_CREATE')) {
    return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.CannotPlace'));
  }
  const token = await actor.getTokenDocument();
  await canvas.scene.createEmbeddedDocuments('Token', [{ ...token.toObject(), ...viewCentreCorner(token), ...viewedLevel() }]);
}

/**
 * Puts a token with no actor behind it in the middle of the current view.
 * @param {string} name
 * @param {string} path Image path.
 */
export async function placeTokenOnly(name, path) {
  const { x, y } = viewCentreCorner({ width: 1, height: 1 });
  await canvas.scene.createEmbeddedDocuments('Token', [{ name, x, y, ...viewedLevel(), texture: { src: path } }]);
}
