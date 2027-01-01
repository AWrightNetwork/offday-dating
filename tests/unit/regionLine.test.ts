// Crossroads' line under each city (31 Dec): state or province in the US and Canada, the country's name elsewhere.
import assert from 'node:assert/strict';
import { regionLine } from '../../lib/cityLabel';

assert.equal(regionLine({ region: 'TX', country: 'US' }), 'TX');
assert.equal(regionLine({ region: 'ON', country: 'CA' }), 'ON');
assert.equal(regionLine({ region: null, country: 'US' }), 'US');
assert.equal(regionLine({ region: 'ENG', country: 'GB' }), 'United Kingdom');
assert.equal(regionLine({ region: 'NSW', country: 'AU' }), 'Australia');
assert.notEqual(regionLine({ region: null, country: 'DE' }), 'DE');
console.log('regionLine: all checks passed');
