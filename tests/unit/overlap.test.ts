import assert from 'node:assert/strict';
import { overlapTag, cardOverlap, roleLine, daysUntil } from '../../lib/overlap.ts';

assert.deepEqual(overlapTag('off', 'off'), { text: 'Both off', on: true });
assert.equal(overlapTag('show', 'off').text, 'They’re off · you’re working');
assert.equal(overlapTag('off', 'show').text, 'You’re off · they’re working');
assert.equal(overlapTag('travel', 'off').text, 'They’re off · you’re traveling');
assert.equal(overlapTag('show', 'show').text, 'Both working');
assert.equal(overlapTag('show', 'travel').text, 'You’re working · they’re traveling');
for (const t of ['show', 'off', 'travel']) for (const u of ['show', 'off', 'travel']) assert.ok(!/show/i.test(overlapTag(t, u).text), 'never says show');

assert.equal(daysUntil('2026-12-10', '2026-12-01'), 9);
assert.equal(daysUntil('2027-01-02', '2026-12-31'), 2);
const c = cardOverlap([{ date: '2026-12-10', city: 'Denver', my_day: 'off', their_day: 'off' }, { date: '2026-12-26', city: 'Chicago', my_day: 'show', their_day: 'off' }], '2026-12-01')!;
assert.equal(c.lead, 'Both off · Denver · Thu, Dec 10 · in 9 days'); assert.equal(c.more, 1);
assert.equal(cardOverlap([], '2026-12-01'), null);
assert.equal(cardOverlap([{ date: '2026-12-02', city: 'Austin', my_day: 'show', their_day: 'off' }], '2026-12-01')!.lead, 'Austin · Wed, Dec 2 · tomorrow');

assert.equal(roleLine('Camera Operator', 'Camera'), 'Camera Operator');
assert.equal(roleLine('Lighting Director', 'Lighting'), 'Lighting Director');
assert.equal(roleLine('Stage Manager', 'Stage management'), 'Stage Manager');
assert.equal(roleLine('1st AD', 'Film and TV production'), '1st AD · Film and TV production');
assert.equal(roleLine(null, 'Audio'), 'Audio');
assert.equal(roleLine('Tour Manager', 'Tour management'), 'Tour Manager');
assert.equal(roleLine('Merch Manager', 'Merch'), 'Merch Manager');
console.log('overlap: all checks passed');
