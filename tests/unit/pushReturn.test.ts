// Allowing notifications in the phone's settings after declining in the app finishes turning them on (31 Dec),
// only for the member who asked, never for the next person on a shared phone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const push = readFileSync(new URL('../../mobile/src/lib/push.ts', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../../mobile/src/app/_layout.tsx', import.meta.url), 'utf8');
const fin = push.slice(push.indexOf('export async function finishPushIfAllowed'));
assert.match(fin, /shouldFinishPush\(\{ wanted, token, uid: who\.user\?\.id \?\? null, granted: perm\.granted \}\)/, 'only for the member who asked on this phone (rule tested in pushShared)');
assert.match(fin, /if \(!wanted \|\| token\) return;/, 'nothing to do if never asked, or already on');
assert.match(fin, /\) await enablePush\(\)/, 'never prompts: only when the phone already allows it');
assert.match(push.slice(push.indexOf('export async function disablePush'), push.indexOf('export async function finishPushIfAllowed')), /removeItem\(WANTED_KEY\)/, 'turning off or signing out forgets the wish');
assert.match(push.slice(push.indexOf('export async function signOutHere')), /await disablePush\(\)/, 'sign-out goes through disablePush');
assert.match(layout, /AppState\.addEventListener\('change', \(st\) => \{ if \(st === 'active'\) finishPushIfAllowed\(\); \}\)/, 'checked on each return to the app');
console.log('pushReturn: all checks passed');
