// The waiting page's links work for applicants (31 Dec): every page it links to accepts someone not yet approved.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const r = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const pending = r('app/pending/page.tsx');
const links = [...pending.matchAll(/href="(\/me\/[a-z]+)"/g)].map((m) => m[1]);
assert.deepEqual([...new Set(links)].sort(), ['/me/profile', '/me/travel']);
assert.match(r('app/(open)/layout.tsx'), /requireMember\(\{ allowPending: true \}\)/, 'the open layout lets applicants in');
assert.match(r('app/(open)/layout.tsx'), /\{member && <TabBar/, 'tabs only for members');
for (const page of [...links, '/me/preview']) {
  const f = `app/(open)${page}/page.tsx`;
  assert.ok(existsSync(new URL(`../../${f}`, import.meta.url)), `${page} lives under (open)`);
  assert.ok(!existsSync(new URL(`../../app/(app)${page}/page.tsx`, import.meta.url)), `${page} is not also under (app)`);
  assert.match(r(f), /requireMember\(\{ allowPending: true \}\)/, `${page} accepts applicants`);
}
// Back goes to the waiting page for applicants, to Me for members.
assert.match(r('app/(open)/me/travel/page.tsx'), /profile\.status === 'approved' \? '\/me' : '\/pending'/);
assert.match(r('app/(open)/me/profile/page.tsx'), /me\.status === 'approved' \? '\/me' : '\/pending'/);
console.log('pendingLinks: all checks passed');
