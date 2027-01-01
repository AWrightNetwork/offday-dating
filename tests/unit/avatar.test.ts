// Round avatars (29 Dec finding): the letter shown when there is no photo or the photo fails to load, on web and app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avatarInitial } from '../../lib/avatar';

assert.equal(avatarInitial('maya'), 'M');
assert.equal(avatarInitial('  Ben '), 'B', 'leading spaces ignored');
assert.equal(avatarInitial(''), '?');
assert.equal(avatarInitial(null), '?');
assert.equal(avatarInitial(undefined), '?');
assert.equal(avatarInitial('Émile'), 'É', 'accented letter kept');
assert.equal(avatarInitial('😀 Sam'), '😀', 'an emoji is one character, not half of one');

// Both avatars fall back to the letter when the photo fails, and retry when the link changes.
const web = readFileSync(new URL('../../components/Avatar.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../mobile/src/components/Avatar.tsx', import.meta.url), 'utf8');
for (const [where, t] of [['web', web], ['app', app]] as const) {
  assert.match(t, /avatarInitial\(name\)/, `${where}: the letter comes from lib/avatar`);
  assert.match(t, /onError=\{\(\) => setFailed\(url\)\}/, `${where}: a failed photo shows the letter`);
  assert.match(t, /failed !== url/, `${where}: a new link is tried again`);
  assert.doesNotMatch(t, /charAt\(0\)/, `${where}: no private copy of the letter rule`);
}
assert.match(web, /naturalWidth === 0/, 'web: a photo that failed before the page was interactive is caught too');
const photo = readFileSync(new URL('../../mobile/src/components/Photo.tsx', import.meta.url), 'utf8');
assert.match(photo, /onError=\{onError \?/, 'app: Photo passes load errors on');
console.log('avatar: all checks passed');

// Larger photos (31 Dec): a failed link is left out; a new link for the same file is tried again.
import { photoShown, withFailed } from '../../lib/avatar';
{
  const none: ReadonlySet<string> = new Set();
  assert.equal(photoShown('https://x/a?t=1', none), true);
  assert.equal(photoShown(undefined, none), false, 'no link, no photo');
  assert.equal(photoShown('', none), false);
  const one = withFailed(none, 'https://x/a?t=1');
  assert.equal(photoShown('https://x/a?t=1', one), false, 'a failed link shows the letter');
  assert.equal(photoShown('https://x/a?t=2', one), true, 'a new signed link is tried again');
  assert.equal(withFailed(one, 'https://x/a?t=1'), one, 'a repeated failure changes nothing (no extra render)');
  assert.equal(none.size, 0, 'the earlier set is not changed');
  console.log('avatar (larger photos): all checks passed');
}
