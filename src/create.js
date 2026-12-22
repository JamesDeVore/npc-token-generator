import { artUpdate } from './art.js';
import { MODULE_ID } from './constants.js';

export const actorTypeChoices = (types, labels, localize) => types
  .filter((type) => type !== 'base')
  .map((type) => ({ type, label: labels[type] ? localize(labels[type]) : type }));

/** Top-left corner that centres a token of this grid size on the given point. */
export const centredTokenPosition = (centre, { width, height }, { sizeX, sizeY }) => ({
  x: centre.x - (width * sizeX) / 2,
  y: centre.y - (height * sizeY) / 2,
});

/** Creates a bare actor wearing the image. The actor is deleted again if the art cannot be applied. */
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

/** Puts the actor's token in the middle of the current view, if this user may create tokens. */
export async function placeToken(actor) {
  if (!game.user.can('TOKEN_CREATE')) {
    return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.CannotPlace'));
  }
  const token = await actor.getTokenDocument();
  // The stage pivot is the scene point at the centre of the view.
  const corner = centredTokenPosition(canvas.stage.pivot, token, canvas.grid);
  const { x, y } = canvas.grid.getSnappedPoint(corner, { mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_VERTEX });
  await canvas.scene.createEmbeddedDocuments('Token', [{ ...token.toObject(), x, y }]);
}
