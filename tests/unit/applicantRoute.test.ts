// Applicants never get a link that bounces them to the waiting page (31 Dec): the travel schedule only links to
// Crossroads for approved members, on web (including setup) and in the app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const web = r('components/RoutingEditor.tsx'), app = r('mobile/src/components/RouteEditor.tsx');
assert.match(web, /member = false/, 'web: off unless the page says the person is a member');
assert.match(r('app/(open)/me/travel/page.tsx'), /member=\{profile\.status === 'approved'\}/);
assert.doesNotMatch(r('app/onboarding/page.tsx'), /<RoutingEditor[^>]*member/, 'setup never links out to Crossroads');
assert.match(app, /setMember\(data\?\.status === 'approved'\)/, 'app: from the member\'s own status');
for (const t of [web, app]) assert.match(t, /Once you(&apos;|’)re in, Crossroads shows who crosses your route\./, 'applicants are told what happens once they\'re in');
console.log('applicantRoute: all checks passed');
