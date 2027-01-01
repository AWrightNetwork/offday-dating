// Everything the website or the app saves on a device is accounted for (24 Dec). The runbook rule: anything saved
// about one member must either be cleared by the one sign-out path (signOutHere) or name its member; device settings
// (sounds, vibration, reduce motion) belong to the phone or browser and stay on purpose. The photo cache (20 Dec) and
// the setup step (21 Dec) each broke this for a day and were found only by sweeping. This test is that sweep, run on
// every change: a new place that writes to device storage fails it until it is listed below with its reason.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const repo = new URL('../../', import.meta.url).pathname;

function sources(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'node_modules' && !f.startsWith('.')) sources(p, out); }
    else if (/\.(ts|tsx)$/.test(p) && !p.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

type Why = 'names its member' | 'cleared at sign-out' | 'the sign-in session itself' | 'device setting' | 'not about a member';
// file → the first argument of each write in it, as far as its first comma or closing bracket, → why it's allowed to stay on the device.
const ALLOWED: Record<string, Record<string, Why>> = {
  'app/onboarding/page.tsx': { KEY: 'names its member' },                       // "<user id>:<step>" (lib/onboardingStep)
  'mobile/src/app/onboarding.tsx': { KEY: 'names its member' },
  'mobile/src/lib/push.ts': { TOKEN_KEY: 'cleared at sign-out', WANTED_KEY: 'names its member', RELEASE_KEY: 'names its member', FORGET_KEY: 'device setting' },   // wanted: "<user id>", also removed by disablePush                 // disablePush, first step of signOutHere
  'mobile/src/lib/secureSession.ts': { 'keyName(name': 'the sign-in session itself', name: 'the sign-in session itself' },
  'mobile/src/lib/motion.ts': { MOTION_KEY: 'device setting' },
  'mobile/src/lib/feedback.ts': { SOUND_KEY: 'device setting', HAPTICS_KEY: 'device setting' },
  'lib/motion.ts': { MOTION_KEY: 'device setting' },
  'lib/feedback.ts': { k: 'device setting' },                                     // write(SOUND_KEY | HAPTICS_KEY, …)
  'components/Splash.tsx': { "'od-splash'": 'not about a member' },               // splash shown once per browser tab
  'mobile/src/components/NotifyAsk.tsx': { NOTIFY_ASK_KEY: 'names its member' },   // "Not now" to the notification ask: "<user id>:<date>"
};

const WRITE = /\b(localStorage|sessionStorage|AsyncStorage|SecureStore|encrypted)\s*\.\s*(setItem|setItemAsync)\s*\(\s*([^,)]+)/g;
const found: Record<string, Set<string>> = {};
for (const root of ['app', 'components', 'lib', 'mobile/src']) {
  for (const file of sources(join(repo, root))) {
    const rel = relative(repo, file);
    for (const m of readFileSync(file, 'utf8').matchAll(WRITE)) (found[rel] ??= new Set()).add(m[3].trim());
  }
}

const unlisted: string[] = [];
for (const [file, args] of Object.entries(found)) for (const a of args) if (!ALLOWED[file]?.[a]) unlisted.push(`${file}: ${a}`);
assert.deepEqual(unlisted, [], `New device storage. List it in tests/unit/deviceStores.test.ts with why it may stay on the device; if it is about one member, name the member in the value or clear it in signOutHere first:\n  ${unlisted.join('\n  ')}`);

// A listed write that no longer exists means the list is stale (renamed key or moved file): keep it honest.
const stale: string[] = [];
for (const [file, args] of Object.entries(ALLOWED)) for (const a of Object.keys(args)) if (!found[file]?.has(a)) stale.push(`${file}: ${a}`);
assert.deepEqual(stale, [], `Listed in deviceStores.test.ts but no longer written:\n  ${stale.join('\n  ')}`);

// What the list says is cleared at sign-out really is: signOutHere starts with disablePush, which removes the push token.
const push = readFileSync(join(repo, 'mobile/src/lib/push.ts'), 'utf8');
const signOut = push.slice(push.indexOf('export async function signOutHere'));
assert.match(signOut, /await disablePush\(\)/, 'signOutHere must forget the phone for push first');
assert.match(push.slice(push.indexOf('export async function disablePush')), /AsyncStorage\.removeItem\(TOKEN_KEY\)/, 'disablePush must remove the saved push token');

// What the list says names its member really does: the saved setup step is "<user id>:<step>".
const step = await import('../../lib/onboardingStep.ts');
assert.ok(Number.isNaN(step.savedStep(step.stepValue('member-a', 3), 'member-b')), 'another member’s saved step must not be resumed');
assert.equal(step.savedStep(step.stepValue('member-a', 3), 'member-a'), 3, 'the same member resumes');

console.log(`deviceStores: all checks passed (${Object.values(found).reduce((n, s) => n + s.size, 0)} device writes in ${Object.keys(found).length} files, each accounted for)`);
