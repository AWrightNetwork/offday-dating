// Empty screens offer a next step (31 Dec), the same on web and app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const web = readFileSync(new URL('../../app/(app)/matches/page.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../mobile/src/app/matches.tsx', import.meta.url), 'utf8');
for (const [name, t, disc, cross] of [['web', web, 'href="/discover"', 'href="/crossroads"'], ['app', app, "router.push('/discover')", "router.push('/')"]] as const) {
  assert.ok(t.includes('No matches yet'), `${name}: says why it's empty`);
  assert.ok(t.includes(disc) && t.includes('Go to Discover'), `${name}: Go to Discover`);
  assert.ok(t.includes(cross) && t.includes('See your Crossroads'), `${name}: See your Crossroads`);
}
console.log('emptyStates: all checks passed');
