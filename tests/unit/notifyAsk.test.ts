// The app asks for notifications on Crossroads, in its own words first (31 Dec).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ask = readFileSync(new URL('../../mobile/src/components/NotifyAsk.tsx', import.meta.url), 'utf8');
const home = readFileSync(new URL('../../mobile/src/app/index.tsx', import.meta.url), 'utf8');
assert.match(home, /<NotifyAsk \/>/, 'Crossroads shows the ask');
assert.match(ask, /onPress=\{denied \? \(\) => Linking\.openSettings\(\) : turnOn\}/, 'the phone prompt opens only after Turn on; blocked phones go to settings');
assert.doesNotMatch(ask.replace(/async function turnOn[\s\S]*?\n  \}/, ''), /enablePush\(/, 'nothing else asks the phone');
assert.match(ask, /AsyncStorage\.setItem\(NOTIFY_ASK_KEY/, '"Not now" is remembered on this phone');
assert.match(ask, /p === 'on' \|\| p === 'unavailable'/, 'hidden when already on, or on a phone that cannot get notifications');
assert.match(ask, /Message text never shows on your lock screen/, 'says what is and is not shown');
const pending = readFileSync(new URL('../../mobile/src/app/pending.tsx', import.meta.url), 'utf8');
assert.match(pending, /<NotifyAsk where="pending" \/>/, 'the waiting screen offers the notification it promises');
assert.match(ask, /Know the moment you’re in/, 'in the applicant\'s terms');
assert.match(readFileSync(new URL('../../app/pending/page.tsx', import.meta.url), 'utf8'), /<PushToggle \/>/, 'website waiting page offers it too');
// Website and app say the same thing to applicants.
const webPending = readFileSync(new URL('../../app/pending/page.tsx', import.meta.url), 'utf8').replace(/&apos;/g, '’');
for (const line of ['Know the moment you’re in', 'We’ll tell you when your profile is approved, then about new crossroads, matches and messages. Message text never shows on your lock screen.'])
  { assert.ok(webPending.includes(line), `web: ${line}`); assert.ok(ask.includes(line), `app: ${line}`); }
console.log('notifyAsk: all checks passed');
