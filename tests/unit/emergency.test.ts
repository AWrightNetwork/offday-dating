import { strict as assert } from 'node:assert';
import { emergencyNumber } from '../../lib/emergency.ts';
assert.equal(emergencyNumber('US'), '911');
assert.equal(emergencyNumber('gb'), '999');
assert.equal(emergencyNumber('AU'), '000');
assert.equal(emergencyNumber('DE'), '112');
assert.equal(emergencyNumber(null), '112');
assert.equal(emergencyNumber(''), '112');
console.log('emergency: ok');
