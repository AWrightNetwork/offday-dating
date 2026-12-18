import { strict as assert } from 'node:assert';
import { respondError } from '../../lib/planErrors.ts';
assert.equal(respondError('That day has passed.'), 'That day has passed.');
assert.equal(respondError('You’re no longer in the same city that day. Suggest another time.'), 'You’re no longer in the same city that day. Suggest another time.');
assert.equal(respondError('not available'), 'This chat has ended.');
assert.equal(respondError(undefined), 'That did not save. Try again.');
console.log('plans: ok');
