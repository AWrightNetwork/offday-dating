// Photo links are reused for the session instead of re-signed on every screen, and never past their safe life.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cachedPhotoUrls, photosToSign, rememberPhotoUrls, clearPhotoCache } from '../../lib/photoCache';

test('reuse, refresh near expiry, and clear on sign-out', () => {
  clearPhotoCache();
  const t0 = 1_000_000;
  assert.deepEqual(photosToSign(['a', 'b', 'a', null], t0), ['a', 'b']);
  rememberPhotoUrls([{ path: 'a', signedUrl: 'https://x/a?t=1' }, { path: 'b', signedUrl: null }], t0);
  assert.deepEqual(cachedPhotoUrls(['a', 'b'], t0 + 30 * 60e3), { a: 'https://x/a?t=1' }, 'reused half an hour later');
  assert.deepEqual(photosToSign(['a', 'b'], t0 + 30 * 60e3), ['b']);
  assert.deepEqual(photosToSign(['a'], t0 + 55 * 60e3), ['a'], 're-signed with under 10 minutes left');
  clearPhotoCache();
  assert.deepEqual(cachedPhotoUrls(['a'], t0), {}, 'nothing survives sign-out');
});
