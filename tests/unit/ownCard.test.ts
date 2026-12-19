import assert from 'node:assert/strict';
import { ageYears, toOwnCard } from '../../lib/ownCard';

assert.equal(ageYears('1990-12-20', '2026-12-19'), 35, 'birthday tomorrow');
assert.equal(ageYears('1990-12-19', '2026-12-19'), 36, 'birthday today');
const c = toOwnCard({ id: 'u', first_name: 'Alex', birth_date: '1992-03-01', role_title: 'Production manager', bio: 'A walk.', mode: 'date', verification: 'verified',
  role: { name: 'Production' }, city: { name: 'Los Angeles' } }, ['u/1.jpg'], '2026-12-19');
assert.equal(c.age, 34); assert.equal(c.verified, true); assert.equal(c.home_city, 'Los Angeles'); assert.deepEqual(c.shared, [], 'no shared days in your own preview');
console.log('ownCard: all checks passed');
