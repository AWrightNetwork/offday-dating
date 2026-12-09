import { strict as assert } from 'node:assert';
import { ROWS, counts, share, type Dashboard } from '../../lib/pilotDashboard.ts';

const keys = ROWS.map((r) => r.key);
for (const k of ['registrations', 'approved', 'completed_profiles', 'pending', 'with_upcoming_routes', 'route_overlaps', 'discoverable_overlaps', 'likes', 'matches',
  'conversations', 'plans_proposed', 'plans_accepted', 'meetings_confirmed', 'reports', 'blocks']) {
  assert.ok(keys.includes(k as keyof Dashboard), `dashboard shows ${k}`);
}
assert.equal(new Set(keys).size, keys.length, 'no measure twice');

const d = { since: '2026-12-09', no_profile: 1, likes: { pilot: 4, test: 2 } } as unknown as Dashboard;
assert.deepEqual(counts(d, 'likes'), { pilot: 4, test: 2 });
assert.deepEqual(counts(d, 'matches'), { pilot: 0, test: 0 }, 'missing measure reads as zero');
assert.equal(share(1, 4), '25%');
assert.equal(share(1, 0), null);

console.log('pilotDashboard: all checks passed');
