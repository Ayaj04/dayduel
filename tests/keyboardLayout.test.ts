import test from 'node:test';
import assert from 'node:assert/strict';
import { focusedInputScrollDelta } from '../src/lib/keyboardLayout.ts';

test('focused field stays still when fully visible and scrolls into a smaller viewport', () => {
  assert.equal(focusedInputScrollDelta(40, 500, 300, 52), 0);
  assert.equal(focusedInputScrollDelta(40, 300, 300, 52), 28);
  assert.equal(focusedInputScrollDelta(40, 300, 20, 52), -36);
});

test('tall multiline fields align at the top instead of jumping past their cursor', () => {
  assert.equal(focusedInputScrollDelta(40, 140, 200, 180), 144);
  assert.equal(focusedInputScrollDelta(40, 0, 200, 180), 0);
});
