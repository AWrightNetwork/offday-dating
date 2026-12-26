import assert from 'node:assert/strict';
import { planTimes, googleCalLink, planIcs, planEvent, foldIcsLine } from '../../lib/calendar.ts';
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
assert.equal(g.searchParams.get('location'), 'Crema, Main St, Nashville, TN');

const ics = planIcs(base, 'Maya', new Date('2026-12-02T16:00:00Z'));
assert.match(ics, /BEGIN:VEVENT\r\n/);
assert.match(ics, /DTSTART:20261210T190000\r\n/);          // floating local time, no Z
assert.match(ics, /DTSTAMP:20261202T160000Z\r\n/);
assert.match(ics, /LOCATION:Crema\\, Main St\\, Nashville\\, TN\r\n/); // commas escaped, state kept (S28)
assert.ok(!/maya@|phone|last name/i.test(ics));             // first name only
assert.equal(planEvent(base, 'Maya').location, 'Crema, Main St, Nashville, TN', 'the phone’s own calendar screen gets the same place');

// Lines stay within 75 bytes (RFC 5545): a long place with its city and country is folded, never cut, and no
// letter is split across lines.
const long = planIcs({ ...base, place: 'Café Éclair — the rooftop bar on the 12th floor, next to the old train station',
  city: { name: 'Saint-Jean-sur-Richelieu', region: 'QC', country: 'CA', timezone: 'America/Toronto' } }, 'Maya', new Date('2026-12-02T16:00:00Z'));
const enc = new TextEncoder();
for (const line of long.split('\r\n')) assert.ok(enc.encode(line).length <= 75, `line within 75 bytes: ${line}`);
const unfolded = long.replace(/\r\n /g, '');
assert.match(unfolded, /LOCATION:Café Éclair — the rooftop bar on the 12th floor\\, next to the old train station\\, Saint-Jean-sur-Richelieu\\, QC\r\n/);
assert.equal(foldIcsLine('SHORT:line'), 'SHORT:line');
assert.equal(foldIcsLine('é'.repeat(40)).split('\r\n')[0], 'é'.repeat(37), 'a two-byte letter is never split');
assert.equal(foldIcsLine(''), '');
console.log('planCalendar: all checks passed');
