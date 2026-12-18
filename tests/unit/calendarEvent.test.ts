import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zonedInstant, planEvent } from '../../lib/calendar';

test('wall-clock time in a city becomes the right moment', () => {
  assert.equal(zonedInstant(2026, 12, 20, 19, 0, 'America/Denver').toISOString(), '2026-12-21T02:00:00.000Z');   // MST, UTC-7
  assert.equal(zonedInstant(2026, 7, 4, 19, 0, 'America/Denver').toISOString(), '2026-07-05T01:00:00.000Z');     // MDT, UTC-6
  assert.equal(zonedInstant(2026, 12, 20, 10, 30, 'Europe/London').toISOString(), '2026-12-20T10:30:00.000Z');
  assert.equal(zonedInstant(2027, 3, 14, 19, 0, 'America/New_York').toISOString(), '2027-03-14T23:00:00.000Z');  // the day clocks change
});

test('the phone calendar event carries title, two hours, place and zone', () => {
  const plan = { id: 'x', plan_date: '2026-12-20', slot: 'evening', start_time: null, kind: 'drinks', place: 'Rooftop bar',
    city: { name: 'Denver', timezone: 'America/Denver' } } as never;
  const e = planEvent(plan, 'Bea');
  assert.equal(e.title, 'Drinks with Bea');
  assert.equal(e.startDate.toISOString(), '2026-12-21T02:00:00.000Z');
  assert.equal(e.endDate.getTime() - e.startDate.getTime(), 2 * 3600_000);
  assert.equal(e.location, 'Rooftop bar, Denver');
  assert.equal(e.timeZone, 'America/Denver');
});
