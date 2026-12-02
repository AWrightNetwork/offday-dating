import assert from 'node:assert/strict';
import { next, isBusy, type Phase } from '../../lib/actionState.ts';

// Normal fast success with a check
let p: Phase = 'idle';
p = next(p, 'press'); assert.equal(p, 'pending');
p = next(p, 'ok'); assert.equal(p, 'done');
p = next(p, 'reset'); assert.equal(p, 'idle');

// Double and triple taps while saving are ignored (one request)
p = next('idle', 'press');
assert.equal(next(p, 'press'), 'pending');
assert.equal(next(next(p, 'slow'), 'press'), 'slow');
assert.ok(isBusy('pending') && isBusy('slow') && !isBusy('done'));

// Spinner only once it's slow; a fast finish never shows it
assert.equal(next('idle', 'slow'), 'idle');
assert.equal(next('done', 'slow'), 'done');
assert.equal(next(next('idle', 'press'), 'slow'), 'slow');

// Failure shakes, then returns to idle so they can try again
p = next(next('idle', 'press'), 'fail'); assert.equal(p, 'failed');
assert.equal(next(p, 'reset'), 'idle');
assert.equal(next(p, 'press'), 'pending', 'retry allowed after a failure');

// Buttons without a done label go straight back to idle
assert.equal(next('pending', 'ok', false), 'idle');
// Late events after reset change nothing
assert.equal(next('idle', 'ok'), 'idle');
assert.equal(next('idle', 'fail'), 'idle');
console.log('actionState: all checks passed');
