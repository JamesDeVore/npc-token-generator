// Systems name these fields differently (dnd5e `details.biography.value`, pf2e `details.biography.appearance`).
const TEXT_PATH = /biography|appearance|notes|description|personality|backstory/i;
const MAX_NOTES = 800;
export const MAX_DETAILS = 2000;

export const stripHtml = (html) => html
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ').trim();

/** Every non-empty string in the actor's system data whose path looks like notes, HTML removed. */
export function noteTexts(data, path = '') {
  if (typeof data === 'string') return TEXT_PATH.test(path) && stripHtml(data) ? [stripHtml(data)] : [];
  if (!data || typeof data !== 'object') return [];
  return Object.entries(data).flatMap(([key, value]) => noteTexts(value, `${path}.${key}`));
}

/** Name, type, item names by item type, then notes, as plain text the image model can use. */
export function actorDetails(actor) {
  const { name, type, items } = actor;
  const byType = Map.groupBy(items.map(({ name: itemName, type: itemType }) => ({ itemName, itemType })), ({ itemType }) => itemType);
  const itemLines = [...byType].map(([itemType, list]) => `${itemType}: ${list.map(({ itemName }) => itemName).join(', ')}`);
  // Live system data can hold circular references; the saved data cannot.
  const { system } = actor.toObject();
  const notes = [...new Set(noteTexts(system))].join(' ').slice(0, MAX_NOTES);
  const lines = [`Name: ${name}`, `Type: ${type}`, ...(notes ? [`Notes: ${notes}`] : []), ...itemLines];
  return lines.join('\n').slice(0, MAX_DETAILS);
}
