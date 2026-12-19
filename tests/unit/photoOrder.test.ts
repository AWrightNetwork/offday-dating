import { test } from 'node:test';
import assert from 'node:assert/strict';
import { movePhoto, changedPositions } from '../../lib/photoOrder';

const P = [{ id: 'a', position: 0 }, { id: 'b', position: 1 }, { id: 'c', position: 4 }];
test('make main, move, and save only what changed', () => {
  const main = movePhoto(P, 'c', 0);
  assert.deepEqual(main.map((p) => p.id), ['c', 'a', 'b']);
  assert.deepEqual(main.map((p) => p.position), [0, 1, 2], 'numbered without gaps');
  assert.deepEqual(changedPositions(P, main), [{ id: 'c', position: 0 }, { id: 'a', position: 1 }, { id: 'b', position: 2 }]);
  assert.deepEqual(movePhoto(P, 'a', 1).map((p) => p.id), ['b', 'a', 'c'], 'move later');
  assert.deepEqual(movePhoto(P, 'a', 9).map((p) => p.id), ['b', 'c', 'a'], 'clamped to the end');
  assert.deepEqual(movePhoto(P, 'zz', 0).map((p) => p.id), ['a', 'b', 'c'], 'unknown id leaves the order');
});
