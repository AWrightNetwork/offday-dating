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
assert.equal(by['2026-12-06'].dayType, 'travel'); assert.equal(by['2026-12-06'].cityId, null);
assert.equal(by['2026-12-07'].cityId, 2);
assert.equal(by['2026-12-08'].cityId, 3);
assert.equal(by['2027-01-03'].cityId, 4, 'January rolls into next year');
assert.equal(by['2027-01-04'].cityId, 5, 'New Orleans, LA is not Los Angeles');
assert.equal(by['2026-12-09'].cityId, null, 'unknown city left for the member to pick');
assert.equal(r.length, 8);
console.log('parseSchedule: all checks passed');
