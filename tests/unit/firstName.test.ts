// First name only (23 Dec): gentle prompt for more than one word, never a block.
import assert from 'node:assert/strict';
import { looksLikeSeveralNames, FIRST_NAME_HINT } from '../../lib/firstName.ts';

for (const n of ['London', 'Jean-Luc', 'Zoë', '  Ana  ', '']) assert.equal(looksLikeSeveralNames(n), false, n);
for (const n of ['London Wright', 'Mary Kate', 'Ana  María López']) assert.equal(looksLikeSeveralNames(n), true, n);
assert.equal(FIRST_NAME_HINT, 'Only your first name is shown');
console.log('firstName: ok');
