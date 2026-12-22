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
  assert.equal(combinePrompt(' goblin ', ' ink wash '), 'goblin. Style: ink wash');
  assert.equal(combinePrompt(' goblin '), 'goblin');
  assert.equal(combinePrompt('goblin', '  '), 'goblin');
});
