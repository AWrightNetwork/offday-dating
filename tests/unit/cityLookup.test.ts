import assert from 'node:assert/strict';
import { makeCityLookup, type CityRow } from '../../lib/cityLookup.ts';

const calls: number[][] = [];
const all: CityRow[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: 'City ' + (i + 1), region: null, country: 'US' }));
const lookup = makeCityLookup(async (ids) => { calls.push(ids); return all.filter((c) => ids.includes(c.id)); });

// Nine city fields on one page: one request.
const got = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 1].map(lookup));
assert.equal(calls.length, 1, 'nine lookups at once make one request');
assert.deepEqual(calls[0], [1, 2, 3, 4, 5, 6, 7, 8]);
assert.equal(got[8]?.name, 'City 1');
// Coming back to the page: no new request.
await Promise.all([1, 5].map(lookup));
assert.equal(calls.length, 1, 'known cities are not fetched again');
// A city that isn't found is asked for again later, not remembered as missing.
assert.equal(await lookup(99), null);
await lookup(99);
assert.equal(calls.length, 3);
// A failed request resolves to null and doesn't stick.
const flaky = makeCityLookup(async () => { throw new Error('offline'); });
assert.equal(await flaky(1), null);
console.log('cityLookup: all checks passed');
