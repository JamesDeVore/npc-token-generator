import assert from 'node:assert/strict';
import test from 'node:test';
import { actorDetails, noteTexts, stripHtml } from '../src/context.js';

/** Like a Foundry actor: live system data can loop back on itself, `toObject()` gives the plain saved data. */
function fakeActor({ system, ...data }) {
  const live = { ...system };
  live.parent = { system: live };
  return { ...data, system: live, toObject: () => ({ ...data, system }) };
}

test('html is reduced to plain text', () => {
  assert.equal(stripHtml('<p>Tall&nbsp;<b>orc</b></p>\n<p>with &amp; scar</p>'), 'Tall orc with & scar');
});

test('notes are found wherever the system keeps them, skipping empty and unrelated fields', () => {
  const dnd5e = { details: { biography: { value: '<p>Scarred veteran</p>', public: '' }, alignment: 'evil' }, attributes: { hp: { value: 7 } } };
  const pf2e = { details: { biography: { appearance: 'Green cloak' }, publicNotes: 'Speaks softly' } };
  assert.deepEqual(noteTexts(dnd5e), ['Scarred veteran']);
  assert.deepEqual(noteTexts(pf2e), ['Green cloak', 'Speaks softly']);
});

test('details list name, type, notes and items grouped by type, capped in length', () => {
  const data = {
    name: 'Grik', type: 'npc',
    system: { details: { biography: { value: '<p>One-eyed goblin</p>' } } },
    items: [{ name: 'Scimitar', type: 'weapon' }, { name: 'Leather', type: 'equipment' }, { name: 'Shortbow', type: 'weapon' }],
  };
  assert.equal(actorDetails(fakeActor(data)),
    'Name: Grik\nType: npc\nNotes: One-eyed goblin\nweapon: Scimitar, Shortbow\nequipment: Leather');
  const huge = { ...data, items: Array.from({ length: 500 }, (_, index) => ({ name: `Item ${index}`, type: 'loot' })) };
  assert.ok(actorDetails(fakeActor(huge)).length <= 2000);
  assert.equal(actorDetails(fakeActor({ name: 'X', type: 'npc', system: {}, items: [] })), 'Name: X\nType: npc');
});
