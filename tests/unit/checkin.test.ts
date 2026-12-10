import assert from 'node:assert/strict';
import { localToday, checkinDue } from '../../lib/checkin.ts';

// 3am UTC on Dec 11 is still Dec 10 in Denver
const t = new Date('2026-12-11T03:00:00Z');
assert.equal(localToday('America/Denver', t), '2026-12-10');
assert.equal(localToday('Europe/London', t), '2026-12-11');
assert.equal(localToday('Not/AZone', t), '2026-12-11'); // bad zone falls back to UTC

assert.equal(checkinDue('2026-12-10', 'America/Denver', t), true, 'the day of the plan, evening');
assert.equal(checkinDue('2026-12-11', 'America/Denver', t), false, 'not before the day');
assert.equal(checkinDue('2026-11-26', 'America/Denver', t), true, '14 days after');
assert.equal(checkinDue('2026-11-25', 'America/Denver', t), false, 'too late');
console.log('checkin: all checks passed');
