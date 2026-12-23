// Systems name these fields differently (dnd5e `details.biography.value`, pf2e `details.biography.appearance`).
const TEXT_PATH = /biography|appearance|notes|description|personality|backstory/i;
const MAX_NOTES = 800;
export const MAX_DETAILS = 2000;

/**
 * Plain text from HTML, with whitespace collapsed. For prompts only: the result is not safe to insert as HTML.
 * @param {string} html
 * @returns {string}
 */
export const stripHtml = (html) => html
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ').trim();

/**
 * Every non-empty string in the actor's system data whose path looks like notes, HTML removed.
 * @param {unknown} data
 * @param {string} [path] Where `data` sits in the system data. Used by the recursion.
 * @returns {string[]}
 */
export function noteTexts(data, path = '') {
  if (typeof data === 'string') return TEXT_PATH.test(path) && stripHtml(data) ? [stripHtml(data)] : [];
  if (!data || typeof data !== 'object') return [];
  return Object.entries(data).flatMap(([key, value]) => noteTexts(value, `${path}.${key}`));
}

/**
 * Name, type, notes, then item names by item type, as plain text the image model can use.
 * @param {Actor} actor
 * @returns {string} At most `MAX_DETAILS` characters.
 */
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
