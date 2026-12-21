import assert from 'node:assert/strict';
import { photoCacheKey } from '../../lib/photoKey.ts';

const a = 'https://x.supabase.co/storage/v1/object/sign/photos/u1/abc.jpg?token=one';
const b = 'https://x.supabase.co/storage/v1/object/sign/photos/u1/abc.jpg?token=two';
const c = 'https://x.supabase.co/storage/v1/object/sign/photos/u1/def.jpg?token=one';
assert.equal(photoCacheKey(a), 'photos/u1/abc.jpg');
assert.equal(photoCacheKey(a), photoCacheKey(b), 'same photo, new link after a restart: same cache entry');
assert.notEqual(photoCacheKey(a), photoCacheKey(c), 'a replaced photo has a new file name: never the old image');
assert.equal(photoCacheKey('http://10.0.2.2:54321/storage/v1/object/sign/photos/u%201/a.jpg?token=t'), 'photos/u 1/a.jpg');
assert.equal(photoCacheKey(undefined), undefined);
console.log('photoKey: all checks passed');
