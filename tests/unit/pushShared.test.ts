// Notifications never carry over between members on one phone (31 Dec). The rules, case by case.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldFinishPush, shouldReleasePhone, askDismissedFor, askDismissValue, pushWaiting } from '../../mobile/src/lib/pushDecision';
const A = 'aaaa', B = 'bbbb';

// A asked on this phone, declined the prompt, then allowed in Settings: finish for A.
assert.equal(shouldFinishPush({ wanted: A, token: null, uid: A, granted: true }), true);
// Still not allowed in Settings: nothing.
assert.equal(shouldFinishPush({ wanted: A, token: null, uid: A, granted: false }), false);
// Already on: nothing.
assert.equal(shouldFinishPush({ wanted: A, token: 'tok', uid: A, granted: true }), false);
// The phone allows notifications (A allowed them), A signed out, B signs in: B is never signed up.
assert.equal(shouldFinishPush({ wanted: null, token: null, uid: B, granted: true }), false, 'sign-out forgot A\'s wish');
// Even if A's wish were somehow left behind, B is not A.
assert.equal(shouldFinishPush({ wanted: A, token: null, uid: B, granted: true }), false, 'never acts for another member');
// Nobody signed in: nothing.
assert.equal(shouldFinishPush({ wanted: A, token: null, uid: null, granted: true }), false);

// On every sign-in the phone is released from anyone else, if it could show notifications at all.
assert.equal(shouldReleasePhone({ uid: B, granted: true }), true);
assert.equal(shouldReleasePhone({ uid: B, granted: false }), false, 'a phone that blocks notifications shows none anyway');
assert.equal(shouldReleasePhone({ uid: null, granted: true }), false);

// Wiring: sign-out forgets both the token and the wish; each sign-in releases the phone.
const push = readFileSync(new URL('../../mobile/src/lib/push.ts', import.meta.url), 'utf8');
const session = readFileSync(new URL('../../mobile/src/lib/session.tsx', import.meta.url), 'utf8');
const disable = push.slice(push.indexOf('export async function disablePush'), push.indexOf('export async function finishPushIfAllowed'));
assert.match(disable, /removeItem\(TOKEN_KEY\)/); assert.match(disable, /removeItem\(WANTED_KEY\)/);
assert.match(push.slice(push.indexOf('export async function signOutHere')), /await disablePush\(\);\n  await clearShownNotifications\(\)/, 'sign-out forgets the phone, then clears shown notifications');
assert.match(session, /if \(event === 'SIGNED_IN'\) releasePhoneFromOthers\(session\?\.user\.id \?\? null\)/);
assert.match(push.slice(push.indexOf('export async function releasePhoneFromOthers')), /rpc\('release_device_push'/);
assert.doesNotMatch(push.slice(push.indexOf('export async function releasePhoneFromOthers')), /register_device_push|requestPermissionsAsync/, 'release adds nothing and never prompts');
// "Not now" to the notification ask belongs to the member who said it.
const saidA = askDismissValue(A, new Date('2026-12-31T12:00:00Z'));
assert.equal(askDismissedFor(saidA, A), true, 'A is not asked again');
assert.equal(askDismissedFor(saidA, B), false, 'B on the same phone is still asked once');
assert.equal(askDismissedFor('2026-12-31T12:00:00.000Z', A), false, 'an old bare date counts for nobody');
assert.equal(askDismissedFor(saidA, null), false);
// Said yes, phone allows it, registration not through yet (build 19 on 1 Jan): 'waiting', only for that member.
assert.equal(pushWaiting({ granted: true, token: null, wanted: A, uid: A }), true, 'A said yes: stop asking A');
assert.equal(pushWaiting({ granted: true, token: null, wanted: A, uid: B }), false, 'B on the same phone is still asked');
assert.equal(pushWaiting({ granted: true, token: 'T', wanted: A, uid: A }), false, 'registered is on, not waiting');
assert.equal(pushWaiting({ granted: false, token: null, wanted: A, uid: A }), false, 'phone not allowing it is not waiting');
// 1 Jan privacy review: a release that didn't go through is retried on launch and return, only for the member it
// was for, and cleared at sign-out; the waiting wording never says notifications are arriving.
const pushSrc = readFileSync(new URL('../../mobile/src/lib/push.ts', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../../mobile/src/app/_layout.tsx', import.meta.url), 'utf8');
assert.ok(/if \(error\) await AsyncStorage\.setItem\(RELEASE_KEY/.test(pushSrc), 'a failed release is remembered');
assert.ok(/who\.user\?\.id !== pending/.test(pushSrc), 'only retried for the member it was for');
assert.ok(/removeItem\(RELEASE_KEY\);\n  \} catch/.test(pushSrc), 'cleared at sign-out');
assert.ok((layout.match(/retryPhoneRelease\(\)/g) ?? []).length >= 2, 'retried on launch and on return');
const ask = readFileSync(new URL('../../mobile/src/components/NotifyAsk.tsx', import.meta.url), 'utf8');
assert.ok(ask.includes('aren’t arriving yet') && !ask.includes('you’re set'), 'the waiting card never implies they work');
// W2 part 4 (1 Jan): the device code. Offline sign-out keeps it; the phone forgets itself once online, signed in or not.
assert.ok(/if \(!error\) await AsyncStorage\.removeItem\(FORGET_KEY\)/.test(pushSrc), 'an online sign-out clears it; an offline one keeps it');
assert.ok(/if \(saved === token\) return;/.test(pushSrc), 'never forgets a registration that is still in use');
assert.ok(/rpc\('forget_device_push'/.test(pushSrc) && /getRandomBytes\(32\)/.test(pushSrc), '32 random bytes, sent only to forget');
assert.ok(/setInterval\(forgetPhoneIfPending/.test(layout) && (layout.match(/forgetPhoneIfPending\(\)/g) ?? []).length >= 2, 'tried on launch, return and while open');
console.log('pushShared: all checks passed');
