import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSoundGate, SOUND_GAP_MS } from '../../lib/soundGate';

test('never two sounds within a second', () => {
  const g = makeSoundGate();
  assert.equal(SOUND_GAP_MS, 1000);
  assert.ok(g.allow('like', false, 10_000), 'first sound plays');
  assert.ok(!g.allow('msg', false, 10_400), 'a second sound 0.4 s later is skipped');
  assert.ok(!g.allow('sent', false, 10_999), 'still inside the second');
  assert.ok(g.allow('ok', false, 11_000), 'a full second later it plays');
});

test('a skipped sound does not push the gap out', () => {
  const g = makeSoundGate();
  g.allow('like', false, 0);
  g.allow('msg', false, 900);
  assert.ok(g.allow('msg', false, 1000), 'measured from the last sound that played');
});

test('the match chime always plays, and starts the gap', () => {
  const g = makeSoundGate();
  g.allow('like', false, 0);
  assert.ok(g.allow('match', false, 100), 'Glass chime right after a like');
  assert.ok(!g.allow('msg', false, 600), 'nothing on top of the chime');
});

test('Try buttons always play', () => {
  const g = makeSoundGate();
  assert.ok(g.allow('like', true, 0));
  assert.ok(g.allow('msg', true, 50));
  assert.ok(!g.allow('ok', false, 500), 'an everyday sound waits after a Try');
});
