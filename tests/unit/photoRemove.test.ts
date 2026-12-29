import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileRemoved, filePaths } from '../../lib/photoRemove';

const P = 'u1/a.jpg';
test('a photo counts as removed only when Storage names that file', () => {
  assert.equal(fileRemoved({ data: [{ name: P }], error: null }, P), true);
  assert.equal(fileRemoved({ data: [{ name: 'a.jpg' }], error: null }, P), true, 'name without its folder');
  assert.equal(fileRemoved({ data: [], error: null }, P), false, 'a refused or missing file comes back empty, with no error');
  assert.equal(fileRemoved({ data: [{ name: 'u1/b.jpg' }], error: null }, P), false, 'another file');
  assert.equal(fileRemoved({ data: [{ name: P }], error: new Error('x') }, P), false, 'an error');
  assert.equal(fileRemoved({ data: null, error: null }, P), false, 'no answer');
  assert.equal(fileRemoved({ data: [null, { name: null }], error: null }, P), false);
});
test('a folder listing becomes file paths, skipping folder entries', () => {
  assert.deepEqual(filePaths('u1', [{ name: 'a.jpg', id: '1' }, { name: 'sub', id: null }, { name: '', id: '2' }]), ['u1/a.jpg']);
  assert.deepEqual(filePaths('u1', null), []);
});
test('web, app and account deletion delete a photo row only after its file is confirmed gone', () => {
  for (const f of ['components/PhotoManager.tsx', 'mobile/src/components/PhotoManager.tsx']) {
    const s = readFileSync(f, 'utf8');
    const body = s.slice(s.indexOf('async function remove('));
    assert.match(body, /if \(!fileRemoved\(await \w+\.storage\.from\('photos'\)\.remove\(\[p\.storage_path\]\), p\.storage_path\)\)/, `${f}: checks the removal`);
    assert.ok(body.indexOf('fileRemoved(') < body.indexOf(".from('photos').delete()"), `${f}: file before row`);
  }
  const del = readFileSync('app/api/account/delete/route.ts', 'utf8');
  assert.match(del, /paths\.every\(\(p\) => fileRemoved\(removed, p\)\)/, 'deletion checks every file');
  assert.match(del, /filePaths\(user\.id, files\)/);
});
