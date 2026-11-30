import assert from 'node:assert/strict';
import { parseSchedule } from '../../lib/parseSchedule.ts';
const cities = [
  { id: 1, name: 'Denver', region: 'CO' }, { id: 2, name: 'Kansas City', region: 'MO' }, { id: 3, name: 'New York', region: 'NY' },
  { id: 4, name: 'Los Angeles', region: 'CA' }, { id: 5, name: 'New Orleans', region: 'LA' }, { id: 6, name: 'Dallas', region: 'TX' },
];
const today = '2026-11-30';
const r = parseSchedule(`TOUR ROUTING — WINTER LEG
Fri Dec 4 — Ball Arena, Denver CO
12/5 OFF Denver
Dec. 6th  Travel day
2026-12-07 Kansas City, MO - T-Mobile Center
8 Dec  Brooklyn — Barclays
1/3 Inglewood Kia Forum
Jan 4 New Orleans, LA
Plaza Hotel notes with no date
Dec 9 Grand Rapids MI`, cities, today);
const by = Object.fromEntries(r.map((x) => [x.date, x]));
assert.equal(by['2026-12-04'].cityId, 1); assert.equal(by['2026-12-04'].dayType, 'show');
assert.equal(by['2026-12-05'].dayType, 'off'); assert.equal(by['2026-12-05'].cityId, 1);
assert.equal(by['2026-12-06'], undefined, 'a travel day with no place is skipped');
assert.equal(by['2026-12-07'].cityId, 2);
assert.equal(by['2026-12-08'].cityId, 3);
assert.equal(by['2027-01-03'].cityId, 4, 'January rolls into next year');
assert.equal(by['2027-01-04'].cityId, 5, 'New Orleans, LA is not Los Angeles');
assert.equal(by['2026-12-09'].cityId, null, 'unknown city left for the member to pick');
assert.equal(r.length, 7);

// A full-year routing with the year only in the header, day-type columns and empty days.
const cities2 = [...cities, { id: 7, name: 'Las Vegas', region: 'NV' }, { id: 8, name: 'Toronto', region: 'ON' },
  { id: 9, name: 'Houston', region: 'TX' }, { id: 10, name: 'Tampa', region: 'FL' }];
const r2 = parseSchedule(`Sample Artist
 2026
 January 1, 2026 – January 4, 2027
DATE   DAY TYPE   VENUE / LOCATION   CITY
THU Jan 1   Show Day   Some Club Dallas   Dallas
SUN Jan 4   Travel Day
MON Jan 5
FRI Jan 30   Show Day   A Nightclub   Las Vegas
FRI Feb 6    Show Day   Beach Bar   Gustavia
SAT Nov 21   Show Day   A Theatre   Toronto
TUE Dec 29   Show Day   Some Club Dallas   Dallas
FRI Jan 1    Show Day   A Silo   Houston
SAT Jan 2    Show Day   A Club   Tampa`, cities2, today);
const b2 = Object.fromEntries(r2.map((x) => [x.date, x]));
assert.equal(b2['2026-01-01'].cityId, 6, 'header year is used, not next year');
assert.equal(b2['2026-01-04'], undefined, 'travel day with no place skipped');
assert.equal(b2['2026-01-05'], undefined, 'empty day skipped');
assert.equal(b2['2026-02-06'].cityId, null); assert.match(b2['2026-02-06'].place, /Gustavia/);
assert.equal(b2['2026-12-29'].cityId, 6);
assert.equal(b2['2027-01-01'].cityId, 9, 'rolls into 2027 after December');
assert.equal(b2['2027-01-02'].cityId, 10);
assert.equal(r2.length, 7);
console.log('parseSchedule: all checks passed');
