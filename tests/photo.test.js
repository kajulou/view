import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitSize } from '../app/js/photo.js';

test('fitSize verkleinert lange Seite auf 1000', () => {
  assert.deepEqual(fitSize(4000, 3000), { w: 1000, h: 750 });
  assert.deepEqual(fitSize(3000, 4000), { w: 750, h: 1000 });
});
test('fitSize vergrößert nie und bleibt ≥ 1', () => {
  assert.deepEqual(fitSize(800, 600), { w: 800, h: 600 });
  assert.deepEqual(fitSize(10000, 5), { w: 1000, h: 1 });
});
