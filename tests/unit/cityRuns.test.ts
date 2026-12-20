import assert from 'node:assert/strict';
import { filterRuns, FILTER_HINT, anyBothOff, offOn, stripDates, cityRuns, runDates, heroLine, type RunStop, type RunPerson } from '../../lib/cityRuns.ts';

const P = (id: string, tier: 0 | 1 | 2, extra: Partial<RunPerson> = {}): RunPerson => ({
  id, first_name: id[0].toUpperCase() + id.slice(1), role_title: null, their_day: tier === 0 ? 'off' : 'show', photo: null,
  match_id: null, is_local: false, crossings: 1, tier, ...extra,
});
const S = (date: string, city: string, my: string, people: RunPerson[] = []): RunStop => ({
  stop_date: date, city_name: city, region: 'XX', country: 'US', my_day: my, is_home: false, people,
});

const runs = cityRuns([
  S('2026-12-25', 'Chicago', 'show', [P('ari', 2), P('maya', 1, { their_day: 'off', match_id: 'm1' })]),
  S('2026-12-26', 'Chicago', 'off', [P('maya', 0, { match_id: 'm1' }), P('jo', 0)]),
  S('2026-12-27', 'Chicago', 'show'),
  S('2026-12-29', 'Chicago', 'off', [P('sol', 0)]), // a gap day: new run
  S('2026-12-10', 'Denver', 'off', [P('sam', 1, { is_local: true })]), // out of order input
]);
assert.equal(runs.length, 3);
assert.deepEqual(runs.map((r) => [r.city_name, r.start, r.end]), [['Denver', '2026-12-10', '2026-12-10'], ['Chicago', '2026-12-25', '2026-12-27'], ['Chicago', '2026-12-29', '2026-12-29']]);
const chi = runs[1];
assert.deepEqual(chi.people.map((p) => p.id), ['maya', 'jo', 'ari'], 'each person once; best day first; matches first among equals');
assert.equal(chi.people[0].date, '2026-12-26', 'Maya shown on her both-off day');
assert.equal(chi.people[0].my_day, 'off');
assert.equal(chi.days.length, 3);

assert.equal(runDates({ start: '2026-12-25', end: '2026-12-26' }), 'Fri, Dec 25 – Sat, Dec 26');
assert.equal(runDates({ start: '2026-12-10', end: '2026-12-10' }), 'Thu, Dec 10');
assert.equal(runDates({ start: '2026-12-31', end: '2027-01-01' }), 'Thu, Dec 31 – Fri, Jan 1');

assert.equal(heroLine(chi), 'Maya and Jo are off too. 1 more is in town.');
assert.equal(heroLine(runs[0]), 'Sam lives there.');
// iPhone QA, 19 Dec: you're working in Dallas and Jess is off. Not "off too", and no "See who's off with you".
const dal = cityRuns([S('2026-12-29', 'Dallas', 'show', [P('jess', 1, { their_day: 'off', match_id: 'm9' })])])[0];
assert.equal(heroLine(dal), 'Jess is off.');
assert.equal(anyBothOff(dal), false);
assert.equal(anyBothOff(chi), true);
// Approved 19 Dec: short route-strip dates; date ideas only on your days off.
assert.equal(stripDates({ start: '2026-12-19', end: '2026-12-19' }), 'Dec 19');
assert.equal(stripDates({ start: '2026-12-29', end: '2026-12-30' }), 'Dec 29–30');
assert.equal(stripDates({ start: '2026-12-31', end: '2027-01-01' }), 'Dec 31–Jan 1');
assert.equal(offOn(dal, '2026-12-29'), false, 'working in Dallas: no date ideas');
assert.equal(offOn(chi, '2026-12-26'), true);
// Filters genuinely differ with mixed data (iPhone QA, 19 Dec: with one matched, off person they looked identical).
const mix = cityRuns([
  S('2027-01-05', 'Austin', 'off', [P('dee', 0), P('eli', 2, { match_id: 'm5' })]),     // Dee both off; Eli both working, matched
  S('2027-01-07', 'Reno', 'show', [P('fay', 1, { their_day: 'off' })]),                 // Fay off, you working
  S('2027-01-09', 'Boise', 'show', [P('gus', 2)]),                                       // Gus both working
]);
const ids = (f: 'all' | 'off' | 'matches') => filterRuns(mix, f).flatMap((r) => r.people.map((p) => p.id)).sort();
assert.deepEqual(ids('all'), ['dee', 'eli', 'fay', 'gus']);
assert.deepEqual(ids('off'), ['dee', 'fay'], 'off days: you, they or both off');
assert.deepEqual(ids('matches'), ['eli']);
assert.equal(filterRuns(mix, 'matches').length, 1, 'stops with nobody left are dropped');
assert.match(FILTER_HINT.off, /you, they or both/);
console.log('cityRuns: all checks passed');
