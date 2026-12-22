import assert from 'node:assert/strict';
import { latestAdultBirthDate } from '../../lib/birthDate';
import { ageYears } from '../../lib/ownCard';

// Same as Postgres: current_date - interval '18 years'.
assert.equal(latestAdultBirthDate('2026-12-22'), '2008-12-22', '18 today is allowed (the old 365.25-day rule refused it)');
assert.equal(latestAdultBirthDate('2026-02-01'), '2008-02-01', 'five leap days in the span: 17 tomorrow is refused (the old rule offered 2008-02-02)');
assert.equal(latestAdultBirthDate('2028-02-29'), '2010-02-28', 'Feb 29 minus 18 years is Feb 28, as in Postgres');
assert.equal(latestAdultBirthDate('2026-03-01'), '2008-03-01');
assert.equal(latestAdultBirthDate('2026-01-01'), '2008-01-01');
assert.match(latestAdultBirthDate(), /^\d{4}-\d{2}-\d{2}$/);
// The profile shows 18 for the limit itself and 17 for the day after.
assert.equal(ageYears(latestAdultBirthDate('2026-12-22'), '2026-12-22'), 18);
assert.equal(ageYears('2008-12-23', '2026-12-22'), 17);
console.log('birthDate: all checks passed');
