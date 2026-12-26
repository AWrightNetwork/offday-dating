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
    city: { name: 'Denver', region: 'CO', country: 'US', timezone: 'America/Denver' } } as never;
  const e = planEvent(plan, 'Bea');
  assert.equal(e.title, 'Drinks with Bea');
  assert.equal(e.startDate.toISOString(), '2026-12-21T02:00:00.000Z');
  assert.equal(e.endDate.getTime() - e.startDate.getTime(), 2 * 3600_000);
  assert.equal(e.location, 'Rooftop bar, Denver, CO');   // the state too: there is more than one Denver-sized name (S28)
  assert.equal(planEvent({ ...(plan as object), city: { name: 'Denver', timezone: 'America/Denver' } } as never, 'Bea').location, 'Rooftop bar, Denver', 'no country on file: the name alone');
  assert.equal(e.timeZone, 'America/Denver');
});

test('more zones: no clock changes, southern summer, and the hour that does not exist', () => {
  assert.equal(zonedInstant(2026, 12, 20, 19, 0, 'Asia/Tokyo').toISOString(), '2026-12-20T10:00:00.000Z');
  assert.equal(zonedInstant(2026, 12, 20, 19, 0, 'Australia/Sydney').toISOString(), '2026-12-20T08:00:00.000Z');   // AEDT, UTC+11
  assert.equal(zonedInstant(2027, 6, 20, 19, 0, 'Australia/Sydney').toISOString(), '2027-06-20T09:00:00.000Z');    // AEST, UTC+10
  // 2:30 on the night clocks jump forward doesn't exist in New York: the event lands within an hour of it, never a day off.
  const gap = zonedInstant(2027, 3, 14, 2, 30, 'America/New_York').getTime();
  assert.ok(Math.abs(gap - Date.parse('2027-03-14T07:00:00Z')) <= 3600_000);
});

test('the result does not depend on the phone\'s own time zone', async () => {
  const { execFileSync } = await import('node:child_process');
  const code = "import('./lib/calendar.ts').then(m=>process.stdout.write(m.zonedInstant(2026,12,20,19,0,'America/Denver').toISOString()))";
  for (const TZ of ['America/Los_Angeles', 'Europe/London', 'Asia/Kolkata']) {
    const resolver = new URL('../../scripts/ts-resolve.mjs', import.meta.url).pathname;   // calendar imports ./cityLabel
    const out = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--import', resolver, '-e', code], { env: { ...process.env, TZ } }).toString();
    assert.equal(out, '2026-12-21T02:00:00.000Z', 'phone set to ' + TZ);
  }
});
