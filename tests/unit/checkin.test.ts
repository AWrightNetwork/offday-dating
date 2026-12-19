import assert from 'node:assert/strict';
import { localToday, checkinDue } from '../../lib/checkin.ts';

// 3am UTC on Dec 11 is still Dec 10 in Denver
const t = new Date('2026-12-11T03:00:00Z');
assert.equal(localToday('America/Denver', t), '2026-12-10');
assert.equal(localToday('Europe/London', t), '2026-12-11');
assert.equal(localToday('Not/AZone', t), '2026-12-11'); // bad zone falls back to UTC

assert.equal(checkinDue('2026-12-10', 'America/Denver', t), false, 'a plan with no time or part of day: not on the day itself');
assert.equal(checkinDue('2026-12-10', 'America/Denver', t, 'afternoon'), true, '8pm in Denver, after an afternoon plan');
assert.equal(checkinDue('2026-12-10', 'America/Denver', t, 'evening'), false, 'not before an evening plan is over');
assert.equal(checkinDue('2026-12-10', 'America/Denver', t, 'afternoon', '19:30'), false, 'a 7:30pm plan: not at 8pm');
assert.equal(checkinDue('2026-12-10', 'America/Denver', t, 'afternoon', '14:00'), true, 'a 2pm plan: asked from 4pm');
assert.equal(checkinDue('2026-12-10', 'America/Denver', new Date('2026-12-10T16:00:00Z'), 'afternoon', '14:00'), false, '9am on the day of a 2pm plan: not yet (the bug found 19 Dec)');
assert.equal(checkinDue('2026-12-10', 'America/Denver', new Date('2026-12-11T15:00:00Z'), 'late'), true, 'a late-night plan: asked the next day');
assert.equal(checkinDue('2026-12-11', 'America/Denver', t), false, 'not before the day');
assert.equal(checkinDue('2026-11-26', 'America/Denver', t), true, '14 days after');
assert.equal(checkinDue('2026-11-25', 'America/Denver', t), false, 'too late');
console.log('checkin: all checks passed');
