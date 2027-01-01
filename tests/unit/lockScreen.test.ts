// Lock-screen notifications reveal as little as possible (Aubrey, 1 Jan 2027): no names, cities, dates, times or places.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const d = readFileSync(new URL('../../app/api/push/dispatch/route.ts', import.meta.url), 'utf8');
for (const t of ["body = 'New message'", "body = 'New crossroads on your route'", "'You have a new off-day plan'", "body = 'You have a new match'"]) assert.ok(d.includes(t), t);
assert.ok(!/\$\{name\}|first_name|c\.name|fmtDate\(/.test(d), 'no names, cities or dates are put into a notification');
assert.ok(!/title = name/.test(d), 'no name as a title');
const push = readFileSync(new URL('../../mobile/src/lib/push.ts', import.meta.url), 'utf8');
assert.ok(push.includes('AndroidNotificationVisibility.PRIVATE'), 'Android follows the member’s lock-screen privacy setting');
console.log('lockScreen: all checks passed');
