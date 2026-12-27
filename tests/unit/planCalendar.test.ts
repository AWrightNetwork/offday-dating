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
// 27 Dec (S31): the file carries the real moment, 7 pm in Nashville (UTC-6 in December) = 01:00 UTC the next day,
// so a calendar on another zone shows the right hour. It used to be floating (no Z), read in the calendar's own zone.
assert.match(ics, /DTSTART:20261211T010000Z\r\n/);
assert.match(ics, /DTEND:20261211T030000Z\r\n/);
assert.doesNotMatch(ics, /DTSTART:\d{8}T\d{6}\r\n/, 'no floating start when the city has a time zone');
// Summer time: 7 pm in Denver on 4 July is 01:00 UTC on 5 July (UTC-6), in January 02:00 UTC (UTC-7)
const den = { ...base, city: { name: 'Denver', region: 'CO', country: 'US', timezone: 'America/Denver' } };
assert.match(planIcs({ ...den, plan_date: '2027-07-04' }, 'Maya'), /DTSTART:20270705T010000Z\r\n/);
assert.match(planIcs({ ...den, plan_date: '2027-01-09' }, 'Maya'), /DTSTART:20270110T020000Z\r\n/);
// Tokyo, ahead of UTC: a 10 am coffee is 01:00 UTC the same day; a set time wins over the slot
assert.match(planIcs({ ...base, slot: 'morning', start_time: '10:00:00', city: { name: 'Tokyo', region: null, country: 'JP', timezone: 'Asia/Tokyo' } }, 'Maya'),
  /DTSTART:20261210T010000Z\r\nDTEND:20261210T030000Z\r\n/);
// The calendar file and the phone's own event screen agree on the moment
assert.equal(planEvent(den, 'Maya').startDate.toISOString(), '2026-12-11T02:00:00.000Z');
// No zone on file, or one the device can't read: floating clock time, as before
assert.match(planIcs({ ...base, city: { name: 'Nashville', region: 'TN', country: 'US', timezone: null } } as never, 'Maya'), /DTSTART:20261210T190000\r\n/);
assert.match(planIcs({ ...base, city: { name: 'Nashville', region: 'TN', country: 'US', timezone: 'Not/AZone' } }, 'Maya'), /DTSTART:20261210T190000\r\n/);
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
