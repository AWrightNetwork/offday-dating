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
// S32: a tour sheet pasted mid-tour with no year anywhere. Days more than a week past used to be put a year
// later and kept as stops (Oct 3 became next October). The list is now read as one route in time order.
const late = '2026-12-28';
const r3 = parseSchedule(`Oct 3 Denver
Nov 20 Kansas City
Dec 18 New York
Dec 30 Dallas
Jan 3 Los Angeles`, cities, late);
assert.deepEqual(r3.map((x) => x.date), ['2026-10-03', '2026-11-20', '2026-12-18', '2026-12-30', '2027-01-03'],
  'past days of the tour stay in the past; the rest of the route rolls into January');
assert.equal(r3.filter((x) => x.date! >= late).length, 2, 'only Dec 30 and Jan 3 are offered to save');
// A routing for next spring still lands next year.
assert.deepEqual(parseSchedule(`Mar 5 Denver\nMar 7 Dallas`, cities, late).map((x) => x.date), ['2027-03-05', '2027-03-07']);
// Pasted in the new year, last December's days stay last December.
assert.deepEqual(parseSchedule(`Dec 20 Denver\nDec 30 Dallas\nJan 5 Brooklyn`, cities, '2027-01-02').map((x) => x.date),
  ['2026-12-20', '2026-12-30', '2027-01-05']);
// A single date keeps the line-by-line rule (a lone Dec 18 reads as next December).
assert.deepEqual(parseSchedule(`Dec 18 Denver`, cities, late).map((x) => x.date), ['2027-12-18']);
// A route that is entirely over reads as next year, as before (ambiguous; the member sees every row before saving).
assert.deepEqual(parseSchedule(`Oct 3 Denver\nNov 20 Kansas City`, cities, late).map((x) => x.date), ['2027-10-03', '2027-11-20']);
// Rows out of order (a step back that is not New Year's) keep the line-by-line rule.
assert.deepEqual(parseSchedule(`Mar 5 Denver\nFeb 1 Dallas`, cities, late).map((x) => x.date), ['2027-02-01', '2027-03-05']);
// A row with its own year doesn't move, and the yearless rows around it still read as a route.
assert.deepEqual(parseSchedule(`Nov 2 Denver\n2027-06-01 Dallas\nDec 30 Brooklyn`, cities, late).map((x) => x.date),
  ['2026-11-02', '2026-12-30', '2027-06-01']);
console.log('parseSchedule: all checks passed');
