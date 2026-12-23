import assert from 'node:assert/strict';
import test from 'node:test';
import { combinePrompt, DEFAULT_PRESETS, parsePresets } from '../src/presets.js';

test('presets are parsed one per line, split on the first colon, skipping malformed lines', () => {
  const text = ' Ink : ink wash: black \r\n\nno colon\n: no name\nEmpty:  \n';
  assert.deepEqual(parsePresets(text), [{ name: 'Ink', prompt: 'ink wash: black' }]);
  assert.deepEqual(parsePresets(''), []);
  assert.equal(parsePresets(DEFAULT_PRESETS).length, 3);
});

test('the style text is appended only when there is one', () => {
  assert.match(combinePrompt(' goblin ', ' ink wash '), /token.* Subject: goblin\. Style: ink wash$/);
  assert.match(combinePrompt(' goblin '), /token.* Subject: goblin$/);
  assert.match(combinePrompt('goblin', '  '), /Subject: goblin$/);
});

test('reference-image guidance is added only when refs are attached', () => {
  assert.match(combinePrompt('goblin', 'ink', '', true), /Style: ink\. Use the attached reference image/);
  assert.doesNotMatch(combinePrompt('goblin', 'ink'), /reference/);
});

test('character details go last, only when there are some', () => {
  assert.match(combinePrompt('goblin', 'ink', ' Name: Grik '), /Subject: goblin\. Style: ink\n\nCharacter details:\nName: Grik$/);
  assert.match(combinePrompt('goblin', '', '  '), /Subject: goblin$/);
});
