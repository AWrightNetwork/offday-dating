// Me → Edit profile sends only what the database lets a member change (checked against the migration's own grant),
// on the website and in the app alike.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { profileEditPatch } from '../../lib/profileEdit.ts';

// Every "grant update (…) on public.profiles to authenticated" across the migrations. Column grants add up in Postgres,
// so a later grant of one more column (yes_to, 1 Jan 2027) extends the list rather than replacing it.
const dir = new URL('../../supabase/migrations/', import.meta.url);
let allowed: string[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
  for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/grant\s+update\s*\(([^)]*)\)\s*on\s+public\.profiles\s+to\s+authenticated/gi))
    allowed = [...new Set([...allowed, ...m[1].split(',').map((x) => x.trim())])];
}
assert.ok(allowed.includes('first_name') && !allowed.includes('verification'), `found the member update grant: ${allowed.join(', ')}`);

// What the app's edit screen holds after loading (it includes verification, which once went back out).
const loaded = { first_name: '  Ari ', role_category_id: 4, role_title: ' Monitor engineer ', home_city_id: 12, bio: '', mode: 'date',
  verification: 'unverified', birth_date: '1990-01-01', status: 'approved' };
const patch = profileEditPatch(loaded);
for (const k of Object.keys(patch)) assert.ok(allowed.includes(k), `"${k}" is a column a member may update`);
for (const k of ['verification', 'birth_date', 'status']) assert.ok(!(k in patch), `${k} is never sent`);
assert.deepEqual(patch, { first_name: 'Ari', role_category_id: 4, role_title: 'Monitor engineer', home_city_id: 12, bio: null, mode: 'date' });
assert.equal(profileEditPatch({ ...loaded, role_title: '   ' }).role_title, null, 'a blank role is saved as none');
assert.equal(profileEditPatch({ ...loaded, bio: ' Tacos. ' }).bio, 'Tacos.');

// Both screens use it, and neither builds its own update any more.
const web = readFileSync(new URL('../../app/(open)/me/profile/MeProfileClient.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../mobile/src/app/me/profile.tsx', import.meta.url), 'utf8');
for (const [name, t] of [['web', web], ['app', app]] as const) {
  assert.match(t, /\.update\(profileEditPatch\(v\)\)/, `${name} saves through profileEditPatch`);
  assert.doesNotMatch(t, /\.\.\.rest/, `${name} no longer spreads the form values into the update`);
}
console.log('profileEdit: all checks passed');
