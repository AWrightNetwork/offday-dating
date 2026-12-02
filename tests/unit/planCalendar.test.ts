import assert from 'node:assert/strict';
import { planTimes, googleCalLink, planIcs } from '../../lib/calendar.ts';
import type { Plan } from '../../lib/plans.ts';

const base: Plan = { id: 'p1', match_id: 'm1', proposer_id: 'u1', plan_date: '2026-12-10', slot: 'evening', start_time: null,
  kind: 'coffee', place: 'Crema, Main St', note: null, status: 'accepted', created_at: '', city: { name: 'Nashville', region: 'TN', country: 'US', timezone: 'America/Chicago' } };

// Slot default: evening = 7 PM, two hours
assert.deepEqual(planTimes(base), { start: '20261210T190000', end: '20261210T210000' });
// Set time wins; a late plan crosses midnight correctly
assert.deepEqual(planTimes({ ...base, start_time: '23:30:00' }), { start: '20261210T233000', end: '20261211T013000' });

const g = new URL(googleCalLink(base, 'Maya'));
assert.equal(g.searchParams.get('action'), 'TEMPLATE');
assert.equal(g.searchParams.get('text'), 'Coffee with Maya');
assert.equal(g.searchParams.get('dates'), '20261210T190000/20261210T210000');
assert.equal(g.searchParams.get('ctz'), 'America/Chicago');
assert.equal(g.searchParams.get('location'), 'Crema, Main St, Nashville');

const ics = planIcs(base, 'Maya', new Date('2026-12-02T16:00:00Z'));
assert.match(ics, /BEGIN:VEVENT\r\n/);
assert.match(ics, /DTSTART:20261210T190000\r\n/);          // floating local time, no Z
assert.match(ics, /DTSTAMP:20261202T160000Z\r\n/);
assert.match(ics, /LOCATION:Crema\\, Main St\\, Nashville\r\n/); // commas escaped
assert.ok(!/maya@|phone|last name/i.test(ics));             // first name only
console.log('planCalendar: all checks passed');
