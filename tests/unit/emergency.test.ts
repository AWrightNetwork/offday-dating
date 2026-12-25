import { strict as assert } from 'node:assert';
import { emergencyNumber, dangerLine } from '../../lib/emergency.ts';
assert.equal(emergencyNumber('US'), '911');
assert.equal(emergencyNumber('gb'), '999');
assert.equal(emergencyNumber('AU'), '000');
assert.equal(emergencyNumber('DE'), '112');
assert.equal(emergencyNumber(null), '112');
assert.equal(emergencyNumber(''), '112');
// The safety menu's danger line: today's city when known, never a guessed number.
const general = 'If you’re in danger right now, call your local emergency number (911 in the US).';
assert.equal(dangerLine(null), general);
assert.equal(dangerLine(undefined), general);
assert.equal(dangerLine({ name: 'Austin', country: 'US' }), 'If you’re in danger right now, call 911, the emergency number in Austin.');
assert.equal(dangerLine({ name: 'London', country: 'GB' }), 'If you’re in danger right now, call 999, the emergency number in London.');
assert.equal(dangerLine({ name: 'Berlin', country: 'de' }), 'If you’re in danger right now, call 112, the emergency number in Berlin.');
assert.equal(dangerLine({ name: 'Cairo', country: 'EG' }), general, 'no number on file: the general line, not a guessed 112');
assert.equal(dangerLine({ name: 'Somewhere', country: null }), general);
console.log('emergency: ok');
