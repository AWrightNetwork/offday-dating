// Design consistency between web and native (approved 1 Dec 2026 motion review; Dating first; Work checked model).
// Native must use the web's shared logic, never a copy, and must not reintroduce retired wording.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../mobile/src/', import.meta.url).pathname;
const files: string[] = [];
(function walk(d: string) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
})(root);
const src = (rel: string) => readFileSync(join(root, rel), 'utf8');
const all = files.map((f) => [f.slice(root.length), readFileSync(f, 'utf8')] as const);

// Shared logic, imported from the web's lib (one source of truth).
assert.match(src('components/ActionButton.tsx'), /from '\.\.\/\.\.\/\.\.\/lib\/actionState'/, 'native button uses the web button state machine');
assert.match(src('components/SwipeDeck.tsx'), /from '\.\.\/\.\.\/\.\.\/lib\/swipe'/, 'native swipe uses the web swipe physics');
assert.match(src('app/discover.tsx'), /UNDO_FOR_MS/, 'native Undo uses the shared 5-second window');
assert.doesNotMatch(src('components/SwipeDeck.tsx'), /COMMIT_SHARE\s*=|FLICK_SPEED\s*=|TILT_DIVISOR\s*=/, 'no private copy of the swipe constants');

// Retired wording and models stay retired in member-facing text.
for (const [f, t] of all) {
  const text = t.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');   // ignore comments
  assert.doesNotMatch(text, /['"`>][^'"`<]*\bVerified\b/, `${f}: the generic Verified badge is replaced by "Work checked"`);
  assert.doesNotMatch(text, /['"`>][^'"`<]*\bcrew\b/i, `${f}: no "crew" in user-facing text`);
  assert.doesNotMatch(text, /['"`>][^'"`<]*\bFriends?\b(?! mode)/, `${f}: Dating first, no Friends`);
  assert.doesNotMatch(text, /#1F2A44/i, `${f}: off-brand navy`);
}
console.log('nativeParity: all checks passed');

// Step 3: the match moment keeps the web's exact choreography (durations and delays, in ms).
{
  const webMatch = readFileSync(new URL('../../components/MatchScreen.tsx', import.meta.url), 'utf8');
  const nativeMatch = src('components/MatchScreen.tsx');
  const nums = (t: string) => [...t.matchAll(/(?:duration|delay)\s*:\s*(\d+)|delay\((\d+)\)/g)].map((m) => Number(m[1] ?? m[2])).filter((n) => n !== 160 && n !== 120);
  const web = new Set(nums(webMatch)), nat = new Set(nums(nativeMatch));
  for (const n of [520, 300, 480, 320, 620, 260, 700]) { assert.ok(web.has(n), `web match uses ${n} ms`); assert.ok(nat.has(n), `native match uses ${n} ms`); }
  assert.match(webMatch, /M0 120 C60 120 80 70 130 70/); assert.match(nativeMatch, /M0 120 C60 120 80 70 130 70/);
  assert.match(webMatch, /M260 30 C200 30 180 70 130 70/); assert.match(nativeMatch, /M260 30 C200 30 180 70 130 70/);
  assert.match(nativeMatch, /Your paths cross/); assert.match(nativeMatch, /Say hello to/); assert.match(nativeMatch, /matchLine\(/); assert.match(src('../../components/MatchScreen.tsx'), /matchLine\(/); assert.match(nativeMatch, /Keep looking/);
  assert.match(src('components/RouteStrip.tsx'), /duration: 300/, 'route ring travels in 300 ms');
}
console.log('nativeParity (step 3): all checks passed');

// Step 4: content-shaped placeholders instead of full-screen spinners; screens cross-fade at the Quick token.
{
  for (const f of ['app/index.tsx', 'app/discover.tsx', 'app/matches.tsx']) assert.doesNotMatch(src(f), /ActivityIndicator/, `${f}: placeholders, not a spinner`);
  assert.match(src('components/Skeleton.tsx'), /duration: 1300/, 'shine sweeps every 1.3 s, as on the web');
  assert.match(src('components/Skeleton.tsx'), /if \(reduced\) return/, 'shine stops under reduced motion');
  assert.match(src('app/_layout.tsx'), /animation: 'fade', animationDuration: reduced \? T_REDUCED_FADE : T_QUICK/, 'screens cross-fade 160 ms / 120 ms');
}
console.log('nativeParity (step 4): all checks passed');

// Step 5: messages show at once and confirm; typing and arrival timings match the web; shared error wording.
{
  const chat = src('app/chat/[id].tsx');
  assert.match(chat, /Sending…/); assert.match(chat, /Not sent\./); assert.match(chat, /Retry/); assert.match(chat, />Sent</);
  assert.match(chat, /TYPING_SEND_EVERY = 2000/); assert.match(chat, /TYPING_SHOW_FOR = 3500/);
  assert.match(chat, /[cC]hannel\('chat-' \+ id\)/, 'same live channel as the website, so typing works between web and app');
  assert.match(chat, /from '\.\.\/\.\.\/\.\.\/\.\.\/lib\/errors'/, 'shared error wording');
  assert.match(src('app/matches.tsx'), /duration: 400/, 'unread dot pops in 400 ms');
}
// One palette: only the brand's greys (app/styles/base.css), not leftover framework greys.
for (const [f, t] of all) assert.doesNotMatch(t, /#(667085|475467|eaecf0|e4e7ec|c9ccd4)\b/i, `${f}: off-palette grey`);
console.log('nativeParity (step 5): all checks passed');

// Step 6: the native sounds are the web's notes, rendered by scripts/gen-native-sounds.mjs; switches as approved.
{
  const { render, EVENTS } = await import('../../scripts/gen-native-sounds.mjs');
  for (const ev of EVENTS) {
    const file = readFileSync(new URL(`../../mobile/assets/sounds/${ev}.wav`, import.meta.url));
    assert.ok(Buffer.compare(file, render(ev)) === 0, `${ev}.wav matches the web's notes (run node scripts/gen-native-sounds.mjs)`);
  }
  const fb = src('lib/feedback.ts');
  assert.match(fb, /sound = s === 'on'/, 'sound off unless turned on'); assert.match(fb, /haptics = h !== 'off'/, 'haptics on unless turned off');
  assert.match(fb, /playsInSilentMode: false/, 'follows the silent switch');
  assert.match(fb, /SOUND_KEY = 'od-sound'/); assert.match(fb, /HAPTICS_KEY = 'od-haptics'/);
  assert.match(src('components/MatchScreen.tsx'), /play\('match'\); buzz\('match'\)/, 'Glass chime and haptic on the match');
  assert.match(src('app/settings.tsx'), /Follows your phone’s silent switch/);
  // Never two sounds within a second (except the match chime): one shared rule on web and app (W-SND1, 21 Dec).
  const webFb = readFileSync(new URL('../../lib/feedback.ts', import.meta.url), 'utf8');
  for (const [name, t, from] of [['web', webFb, "'./soundGate'"], ['app', fb, "'../../../lib/soundGate'"]] as const) {
    assert.ok(t.includes(`import { makeSoundGate } from ${from}`), `${name} uses the shared sound gate`);
    assert.match(t, /if \(!gate\.allow\(ev, force\)\) return;/, `${name} asks the gate before every sound`);
    assert.doesNotMatch(t, /now - last < 1000/, `${name} has no private copy of the one-second rule`);
  }
}
console.log('nativeParity (step 6): all checks passed');

// Screen matching: native uses the web's tab names and the same Crossroads helpers and wording.
{
  const webTabs = readFileSync(new URL('../../components/TabBar.tsx', import.meta.url), 'utf8');
  for (const label of ['Crossroads', 'Discover', 'Messages', 'Me']) { assert.match(webTabs, new RegExp(`label: '${label}'`)); assert.match(src('components/TabBar.tsx'), new RegExp(`label: '${label}'`)); }
  const xr = src('app/index.tsx');
  for (const shared of ['heroLine', 'overlapTag', 'dateline', 'DAY_IDEAS', 'DAY_LABEL', 'limitMessage']) { assert.match(xr, new RegExp(shared), `Crossroads uses the web's ${shared}`); assert.match(src('../../app/(app)/crossroads/page.tsx'), new RegExp(shared), `web Crossroads uses ${shared}`); }
  for (const words of ['Open the day', 'Keep first meetups somewhere public.', 'See who’s off with you', 'Everyone', 'Off days', 'Your privacy settings are active', 'NO CROSSROADS YET']) assert.ok(xr.includes(words), `Crossroads says "${words}" like the web`);
  assert.match(src('app/matches.tsx'), /Same city · /);
}
console.log('nativeParity (screens): all checks passed');

// Profiles and the safety menu: same reasons, wording, disclosure and database functions as the web.
{
  const webMenu = readFileSync(new URL('../../components/ActionMenu.tsx', import.meta.url), 'utf8');
  const nMenu = src('components/ActionMenu.tsx');
  const reasons = (t: string) => t.match(/const REASONS = (\[[^\]]+\])/)![1];
  assert.equal(reasons(nMenu), reasons(webMenu), 'report reasons identical to the web');
  for (const words of ['Reports go only to the Off Day team.', 'isn’t told who reported them', 'Reports about safety are looked at first.', 'Nobody is reported.', 'won’t be told you blocked or reported them'])
    assert.ok(nMenu.includes(words), `safety wording: ${words}`);
  // The danger line comes from one shared helper (lib/emergency dangerLine) with the member's own stop for today, on both;
  // never a hard-coded 911 in either menu (911 is wrong on a UK or Australian off day).
  for (const [who, f] of [['web', webMenu], ['app', nMenu]] as const) {
    assert.equal((f.match(/dangerLine\(today\)/g) ?? []).length, 2, `${who} menu: both danger lines use dangerLine(today)`);
    assert.match(f, /from\('stops'\)\.select\('city:cities\(name, country\)'\)\.eq\('stop_date', localToday\(\)\)/, `${who} menu: today is the member's own day`);
    assert.doesNotMatch(f, /call 911/i, `${who} menu: no hard-coded 911`);
  }
  assert.ok(webMenu.includes('won&apos;t be told you blocked or reported them'), 'web menu says they are not told');
  for (const fn of ["rpc('block_member'", "rpc('unmatch'", "from('match_mutes')", 'report_reason', 'report_details']) assert.ok(nMenu.includes(fn), `same database call: ${fn}`);
  const person = src('app/people/[id].tsx');
  assert.match(person, /NO_BACKGROUND_CHECKS/, 'profile shows the no-background-checks disclosure');
  assert.match(person, /rpc\('get_profile_card'/);
  const pv = readFileSync(new URL('../../components/ProfileView.tsx', import.meta.url), 'utf8');
  const npv = src('components/ProfileView.tsx');
  for (const words of ['WHERE YOU CROSS PATHS', 'YOU CROSS PATHS', 'Not on your route yet', 'S PERFECT OFF DAY', 'Work checked', 'Only the days you share are shown, to both of you.', 'Tour and company names stay private unless', 'based in']) {
    assert.ok(pv.includes(words), `web profile says "${words}"`); assert.ok(npv.includes(words), `app profile says "${words}"`);
  }
  for (const f of [pv, npv]) assert.match(f, /\/day\//, 'each shared day opens its day page');
}
console.log('nativeParity (profiles and safety): all checks passed');

// Day page, travel schedule, Me screens and planning: same wording and database calls as the web.
{
  const web = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  const pairs: [string, string, string[]][] = [
    ['app/(app)/day/[date]/page.tsx', 'app/day/[date].tsx', ['Who', 'No plans for this day yet. Plans you make in a chat show up here.', 'Only you can see this note.', 'Call {sos}', 'emergencyNumber(stop?.city?.country)', "from('stops').update({ note"]],
    ['components/RoutingEditor.tsx', 'components/RouteEditor.tsx', ['You already have a stop on that date. Change it below.', 'Your travel schedule is private. Others only ever see the days you share a city with them.', 'See who crosses your route']],
    ['components/DiscretionForm.tsx', 'app/me/privacy.tsx', ['Hide me from my own tour, production or team', 'Hide me from my company', 'Reveal my city on the day', 'Take a break', 'Snooze: you’re hidden and Discover and Crossroads pause. Your matches and chats stay. Turn it off any time.', 'Save privacy settings']],
    ['components/BlockedList.tsx', 'app/me/blocked.tsx', ["rpc('my_blocks')", "rpc('unblock_member'", 'will be able to see you again in Discover and Crossroads']],
    ['app/(app)/matches/page.tsx', 'app/matches.tsx', ['NEW MATCHES', 'CONVERSATIONS', 'Swipe a conversation left for options, right to mark it read.', "rpc('ended_matches')", "from('match_mutes')", 'You can still report']],
    ['components/SwipeRow.tsx', 'components/SwipeRow.tsx', ['const OPEN = -192', 'READ = 96', 'Mark read', 'Unmatch', 'Report']],
    ['components/PasteSchedule.tsx', 'components/PasteSchedule.tsx', ["rpc('guess_cities'", "onConflict: 'user_id,stop_date'", 'Paste a whole schedule', 'Nothing is saved until you tap Add.', 'replaces your current stop']],
    ['app/onboarding/page.tsx', 'app/onboarding.tsx', ['Welcome to Off Day', 'Dating for people who travel for work. Setup takes about 3 minutes.', "Only your age is shown. You can", 'Who shouldn', 'Add the name above for this to work.', 'Add a photo to continue', 'No dates yet? Skip this and add them later from Crossroads.', "rpc('submit_for_review')", "rpc('my_route_count')", 'adults_only', "mode: 'date'"]],
    ['app/pending/page.tsx', 'app/pending.tsx', ['Finish your profile', 'Send for review', 'Thanks for applying', "We can't offer membership right now.", 'Apply again', 'Founding beta', 'Profile sent', 'Travel dates added', 'Review by the Off Day team']],
    ['app/account-review/page.tsx', 'app/account-review.tsx', ['Your account has been removed', 'This decision is final.', 'Your account is temporarily restricted']],
    ['components/AccountActions.tsx', 'app/me/account.tsx', ['Type DELETE to confirm', 'Delete my account', 'Could not delete your account. Contact support.', '/api/account/delete']],
    ['components/PlanSheet.tsx', 'components/PlanSheet.tsx', ["rpc('suggest_plan_time'", 'Suggest another time', 'That plan was already answered. Close this and check the chat.', "rpc('propose_plan'", 'You already have 3 open plans in this chat. Wait for an answer first.', 'Pick a busy public place for a first meetup.']],
    ['components/PlanCard.tsx', 'components/PlanCard.tsx', ['Suggest another time', 'You suggested another time', 'acceptLabel(plan)', "rpc('respond_plan'", "rpc('answer_meet_checkin'", 'Only you see your answer. It helps us see if Off Day works.', 'Cancel plan']],
  ];
  for (const [w, n, words] of pairs) {
    const a = web(w), b = src(n);
    for (const x of words) {
      const norm = (t: string) => t.replace(/&apos;|’/g, "'");
      assert.ok(norm(a).includes(norm(x)), `web ${w} has "${x}"`);
      assert.ok(norm(b).includes(norm(x)), `native ${n} has "${x}" like the web`);
    }
  }
}
console.log('nativeParity (day, route, me, plans): all checks passed');

// City suggestions stay in view when they open (they used to open under the phone's keyboard), web and app alike.
{
  const web = readFileSync(new URL('../../components/CityPicker.tsx', import.meta.url), 'utf8');
  assert.match(web, /scrollIntoView\?\.\(\{ block: 'nearest'/, 'web city suggestions scroll into view');
  const nat = src('components/CityPicker.tsx');
  assert.match(nat, /useReveal\(\)/, 'app city suggestions ask their screen to reveal them');
  assert.match(nat, /reveal\(wrap\.current\)/, 'app reveals the field together with its suggestions');
  // Every scrolling screen or sheet that holds a city field provides the reveal, so it is never a silent no-op.
  for (const f of ['app/onboarding.tsx', 'components/Sheet.tsx', 'components/RouteEditor.tsx']) {
    assert.match(src(f), /<RevealContext\.Provider value=\{reveal\}>/, `${f} provides reveal-above-keyboard`);
  }
  for (const f of ['app/onboarding.tsx', 'components/RouteEditor.tsx']) assert.match(src(f), /revealAboveKeyboard\(scroller\)/, `${f} reveals within its own scroller`);
  // A tap on a city suggestion must land while the keyboard is open (lost once in the QA fixes, caught by the journey).
  for (const f of ['app/onboarding.tsx', 'components/RouteEditor.tsx', 'components/SubScreen.tsx', 'app/day/[date].tsx', 'components/Sheet.tsx']) assert.match(src(f), /keyboardShouldPersistTaps="handled"/, `${f} keeps taps while the keyboard is open`);
  // Approved 19 Dec: one title on the plan sheet; whole city names in the route strip; ideas only on days off.
  for (const f of ['components/PlanSheet.tsx', 'components/PasteSchedule.tsx', 'components/ShareDateSheet.tsx', 'components/RouteEditor.tsx', 'components/ProfileForm.tsx', 'app/onboarding.tsx'])
    assert.match(src(f), /titleHidden>/, `${f}: one heading per sheet (approved 19 Dec, wherever it repeats)`);
  assert.doesNotMatch(src('components/RouteStrip.tsx'), /const short =/, 'route strip shows whole city names');
  assert.match(src('components/RouteStrip.tsx'), /stripDates\(r\)/, 'route strip uses the short dates');
  assert.match(src('app/index.tsx'), /offOn\(next, next\.start\) &&/, 'date ideas only on a day off');
  assert.match(src('../../app/(app)/crossroads/page.tsx'), /offOn\(next, next\.start\) &&/, 'web: date ideas only on a day off');
  // Swipe down to close works from the content at its top, and a taken-away gesture springs back.
  const sheetSrc = src('components/Sheet.tsx');
  assert.match(sheetSrc, /onMoveShouldSetPanResponderCapture: \(_e, g\) => offset\.current <= 0/, 'sheet closes by dragging its content down from the top');
  assert.match(sheetSrc, /onPanResponderTerminate: settle/, 'an interrupted drag springs back');
  assert.match(sheetSrc, /bounces=\{false\}/, 'no bounce at the top, so a downward drag reaches the sheet on iPhone');
  assert.match(sheetSrc, /LayoutAnimation\.configureNext/, 'the sheet moves with the keyboard instead of jumping');
  // Android: the keyboard's padding must lift the sheet, so it sits in the column (31 Dec: absolute, it stayed under the keyboard).
  assert.match(sheetSrc, /<KeyboardAvoidingView style=\{\{ flex: 1, justifyContent: 'flex-end' \}\} behavior="padding" enabled=\{!ios\}>/, 'Android sheets sit at the end of the keyboard-avoiding column');
  assert.match(sheetSrc, /!ios && s\.inFlow/, 'Android sheets are not absolutely placed');
  // Crossroads filters share one rule and one explanation on app and web.
  assert.match(src('app/index.tsx'), /filterRuns\(all, filter\)/); assert.match(src('app/index.tsx'), /FILTER_HINT\[filter\]/);
  assert.match(src('../../app/(app)/crossroads/page.tsx'), /filterRuns\(runs, filter\)/); assert.match(src('../../app/(app)/crossroads/page.tsx'), /FILTER_HINT\[filter\]/);
  // Persistent photo cache (approved 20 Dec): every member photo goes through one component that caches on the phone
  // by file name, and photo shapes are read through that cache (no second download).
  const photoC = src('components/Photo.tsx');
  assert.match(photoC, /cacheKey: photoCacheKey\(uri\)/); assert.match(photoC, /cachePolicy="memory-disk"/);
  assert.match(photoC, /contentFit=\{resizeMode\} transition=\{0\}/, 'same crop, no fade');
  for (const f of ['components/SwipeDeck.tsx', 'components/DiscoverStrip.tsx', 'components/ProfileView.tsx', 'components/PhotoManager.tsx', 'components/Avatar.tsx', 'app/settings.tsx', 'app/matches.tsx']) {
    assert.doesNotMatch(src(f), /<Image\b/, `${f}: photos use the cached component`);
    assert.doesNotMatch(src(f), /Image\.getSize/, `${f}: no separate download to read a photo's shape`);
  }
  // S35 (29 Dec): removing a photo deletes its row only after Storage names the file as removed, on web and app.
  assert.match(src('components/PhotoManager.tsx'), /fileRemoved\(await supabase\.storage\.from\('photos'\)\.remove/, 'app: photo removal is checked');
  assert.match(src('../../components/PhotoManager.tsx'), /fileRemoved\(await sb\.storage\.from\('photos'\)\.remove/, 'web: photo removal is checked');
  // iPhone QA, 19 Dec (Build 5): chat stays on the latest message when the keyboard opens; no gap above the keyboard.
  const chat = src('app/chat/[id].tsx');
  assert.match(chat, /keyboardDidShow', \(\) => toEnd\(true\)/, 'opening the keyboard scrolls to the latest message');
  assert.match(chat, /paddingBottom: kbOpen \? 8/, 'no home-bar gap above the keyboard');
  assert.match(chat, /atEnd\.current = true;/, 'sending returns to the latest message');
  // iPhone QA, 19 Dec: Crossroads pads for the status bar itself, so iOS must not add the same space again.
  // On iPhone the system adds it (so the pull-to-refresh spinner sits below the status bar); Android pads itself.
  assert.match(src('app/index.tsx'), /paddingTop: Platform\.OS === 'ios' \? 8 : insets\.top \+ 8/, 'no doubled top space on Crossroads, spinner visible');
  // iPhone QA, 19 Dec: a sheet sits on the keyboard on iOS and scrolls the focused field into its own view.
  const sheet = src('components/Sheet.tsx');
  assert.match(sheet, /keyboardWillShow/, 'the sheet follows the keyboard on iOS');
  assert.match(sheet, /bottom: kb/, 'the sheet sits on top of the keyboard');
  assert.match(sheet, /measureLayout\(inner/, 'the focused field is measured inside the sheet, not against the screen');
  assert.match(sheet, /keyboardDismissMode/, 'dragging the sheet content dismisses the keyboard');
  assert.match(src('components/ShareDateSheet.tsx'), /onFocus=\{\(\) => reveal\(wrap\.current\)\}/, 'sheet fields scroll into view when focused');
  assert.match(src('lib/reveal.ts'), /scrollResponderScrollNativeHandleToKeyboard\(node, REVEAL_GAP, true\)/, 'scrolls only as far as needed, never past the top');
}
console.log('nativeParity (city suggestions above the keyboard): all checks passed');

// Push on phones and browsers (A4, 18 Dec): turned on by the member, same promise about the lock screen, and signing
// out forgets the device first on both, so a shared or handed-on device stops getting this member's notifications.
{
  const webToggle = readFileSync(new URL('../../components/PushToggle.tsx', import.meta.url), 'utf8');
  const promise = 'Message text never shows on your lock screen.';
  assert.ok(webToggle.includes(promise) && src('app/settings.tsx').includes(promise), 'same lock-screen promise on web and app');
  assert.match(src('app/settings.tsx'), /enablePush\(\)/, 'the app can turn push on (it was never called before)');
  assert.match(src('lib/push.ts'), /from\('device_push_tokens'\)\.delete\(\)\.eq\('token', token\)/, 'turning off removes this phone');
  assert.ok(src('lib/push.ts').indexOf('await disablePush()') < src('lib/push.ts').indexOf('auth.signOut()'), 'app forgets the phone before signing out');
  // Photos kept on the phone (approved 20 Dec) are other members' photos: removed on sign-out and account deletion (21 Dec).
  assert.ok(src('lib/push.ts').indexOf('await forgetPhotosOnPhone()') > -1 && src('lib/push.ts').indexOf('await forgetPhotosOnPhone()') < src('lib/push.ts').indexOf('auth.signOut()'), 'app removes the photos kept on the phone before signing out');
  assert.match(src('lib/photoDisk.ts'), /Image\.clearDiskCache\(\)/); assert.match(src('lib/photoDisk.ts'), /Image\.clearMemoryCache\(\)/);
  assert.match(src('app/me/account.tsx'), /signOutHere\(\)/, 'deleting the account ends in signOutHere, so its photos leave the phone too');
  for (const [f, t] of all) {
    if (f === 'lib/push.ts') continue;
    assert.doesNotMatch(t, /auth\.signOut\(/, `${f}: sign out through signOutHere so the phone is forgotten for push`);
  }
  const webSignOut = readFileSync(new URL('../../lib/signOutHere.ts', import.meta.url), 'utf8');
  assert.ok(webSignOut.indexOf("from('push_subscriptions').delete()") < webSignOut.indexOf('auth.signOut()'), 'web forgets the browser before signing out');
  for (const w of ['components/SignOutButton.tsx', 'components/AccountActions.tsx']) {
    const t = readFileSync(new URL(`../../${w}`, import.meta.url), 'utf8');
    assert.match(t, /signOutHere\(\)/, `${w} signs out through signOutHere`);
  }
  assert.match(src('app/_layout.tsx'), /addNotificationResponseReceivedListener/, 'tapping a push opens its screen');
  // 26 Dec pm: signing out (and deleting the account, which ends in signing out) takes this member's notifications off
  // the device too: on a shared phone or computer "Jordan sent you a message" stayed in the list, with the app-icon
  // number, for the next person. Web deletion used to call auth.signOut() directly and skipped all of it.
  const app = src('lib/push.ts');
  const appClear = app.slice(app.indexOf('export async function clearShownNotifications'), app.indexOf('/** Sign out on this phone'));
  for (const call of ['dismissAllNotificationsAsync()', 'setBadgeCountAsync(0)', 'clearLastNotificationResponse()']) {
    assert.ok(appClear.includes(call), `app sign-out clears shown notifications: ${call}`);
  }
  const appOut = app.slice(app.indexOf('export async function signOutHere'));
  assert.ok(appOut.indexOf('await clearShownNotifications()') > -1 && appOut.indexOf('await clearShownNotifications()') < appOut.indexOf('auth.signOut()'), 'app clears shown notifications before signing out');
  const webOut = webSignOut.slice(webSignOut.indexOf('export async function signOutHere'), webSignOut.indexOf('async function clearShownNotifications'));
  assert.ok(webOut.indexOf('await clearShownNotifications()') > -1 && webOut.indexOf('await clearShownNotifications()') < webOut.indexOf('auth.signOut()'), 'web clears shown notifications before signing out');
  assert.match(webSignOut, /getNotifications\(\)/); assert.match(webSignOut, /clearAppBadge/);
  const webDelete = readFileSync(new URL('../../components/AccountActions.tsx', import.meta.url), 'utf8');
  const del = webDelete.slice(webDelete.indexOf('async function del'));
  assert.match(del.slice(0, del.indexOf('return (')), /await signOutHere\(\)/, 'web account deletion ends in signOutHere, as the app does');
  for (const dir of ['app', 'components']) {
    for (const f of readdirSync(new URL(`../../${dir}`, import.meta.url), { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(f)) continue;
      const t = readFileSync(new URL(`../../${dir}/${f}`, import.meta.url), 'utf8');
      assert.doesNotMatch(t, /auth\.signOut\(/, `${dir}/${f}: sign out through lib/signOutHere`);
    }
  }
  // One tap, one screen: launch and the listener both report the tap that started the app.
  assert.match(src('app/_layout.tsx'), /pushTapHandler\(/); assert.match(src('app/_layout.tsx'), /clearLastNotificationResponse\(\)/);
  assert.doesNotMatch(src('app/_layout.tsx'), /getLastNotificationResponseAsync/, 'the deprecated launch-tap read is gone');
}
// The saved setup step names its member on web and app (21 Dec): a second account on a shared device is never taken
// into the first one's setup. Every read and write goes through lib/onboardingStep.
{
  const webOnb = readFileSync(new URL('../../app/onboarding/page.tsx', import.meta.url), 'utf8');
  const webPending = readFileSync(new URL('../../app/pending/page.tsx', import.meta.url), 'utf8');
  for (const [f, t] of [['app/onboarding/page.tsx', webOnb], ['app/pending/page.tsx', webPending], ['mobile app/onboarding.tsx', src('app/onboarding.tsx')], ['mobile app/pending.tsx', src('app/pending.tsx')]] as const) {
    assert.match(t, /savedStep\(/, `${f} reads the setup step through savedStep (owner checked)`);
    assert.doesNotMatch(t, /Number\((?:await )?(?:localStorage|AsyncStorage)\.getItem\((?:KEY|ONBOARDING_STEP_KEY)/, `${f}: no unowned read of the setup step`);
  }
  for (const [f, t] of [['app/onboarding/page.tsx', webOnb], ['mobile app/onboarding.tsx', src('app/onboarding.tsx')]] as const) {
    assert.match(t, /setItem\(KEY, stepValue\(/, `${f} saves the setup step with its member`);
  }
}
console.log('nativeParity (push on, push off at sign-out): all checks passed');
// W-COPY1: the day page's dateline comes from one shared function on web and app ("YOU’RE WORKING", never
// "YOU’RE WORK DAY").
{
  const { youreLine } = await import('../../lib/format');
  assert.equal(youreLine('off'), 'YOU’RE OFF');
  assert.equal(youreLine('show'), 'YOU’RE WORKING');
  assert.equal(youreLine('travel'), 'YOU’RE TRAVELING');
  assert.equal(youreLine('unknown'), '');
  const webDay = readFileSync(new URL('../../app/(app)/day/[date]/page.tsx', import.meta.url), 'utf8');
  assert.match(webDay, /youreLine\(stop\.day_type\)/, 'web day page uses youreLine');
  assert.match(src('app/day/[date].tsx'), /youreLine\(stop\.day_type\)/, 'app day page uses youreLine');
  for (const t of [webDay, src('app/day/[date].tsx')]) assert.doesNotMatch(t, /YOU(&apos;|’|')RE \{/, 'no hand-built YOU’RE label');
}
console.log('nativeParity (day dateline): all checks passed');
// iPhone QA #21: what counts as an unread chat comes from one shared rule (lib/unread) on web, app and the push badge,
// so an open "Did you meet?" never leaves a dot or a number behind.
{
  const web = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  for (const [name, t] of [
    ['app TabBar', src('components/TabBar.tsx')], ['app Messages', src('app/matches.tsx')],
    ['web TabBar', web('components/TabBar.tsx')], ['web Messages', web('app/(app)/matches/page.tsx')],
    ['push badge', web('app/api/push/dispatch/route.ts')],
  ] as const) {
    assert.match(t, /unreadChats\(/, `${name} counts unread chats with lib/unread`);
    assert.match(t, /select\('match_id, kind'\)/, `${name} reads each notification's kind`);
  }
}
console.log('nativeParity (unread chats): all checks passed');
// Share My Date: web and app choose the plan to share with one rule (the plan city's date, never UTC).
{
  const web = readFileSync(new URL('../../app/(app)/matches/[id]/page.tsx', import.meta.url), 'utf8');
  for (const [name, t] of [['web chat', web], ['app chat', src('app/chat/[id].tsx')]] as const) {
    assert.match(t, /nextSharePlan\(plans\)/, `${name} picks the plan to share with nextSharePlan`);
    assert.doesNotMatch(t, /toISOString\(\)\.slice\(0, 10\)/, `${name}: no UTC "today"`);
  }
  const webOnb = readFileSync(new URL('../../app/onboarding/page.tsx', import.meta.url), 'utf8');
  for (const [name, t] of [['web onboarding', webOnb], ['app onboarding', src('app/onboarding.tsx')]] as const) {
    assert.doesNotMatch(t, /const today = new Date\(\)\.toISOString/, `${name}: the payoff counts stops from the member's own date`);
  }
}
console.log('nativeParity (Share My Date date): all checks passed');
// "Chat ended" and "Blocked" dates are the device's calendar date, never the UTC date cut from the timestamp.
{
  const { localDateOf } = await import('../../lib/format');
  const n = new Date('2026-12-23T02:00:00Z');
  const want = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  assert.equal(localDateOf('2026-12-23T02:00:00Z'), want);
  assert.equal(localDateOf('not a date'), 'not a date');
  const web = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  for (const [name, t] of [
    ['web chat', web('app/(app)/matches/[id]/page.tsx')], ['web Messages', web('app/(app)/matches/page.tsx')], ['web Blocked', web('components/BlockedList.tsx')],
    ['app chat', src('app/chat/[id].tsx')], ['app Messages', src('app/matches.tsx')], ['app Blocked', src('app/me/blocked.tsx')],
  ] as const) {
    assert.doesNotMatch(t, /_at\.slice\(0, 10\)/, `${name}: no UTC date cut from a timestamp`);
    assert.match(t, /localDateOf\(/, `${name} shows the device's date`);
  }
}
console.log('nativeParity (ended and blocked dates): all checks passed');
// Birth date limit and reapply date (22 Dec pm): one rule for the 18+ limit, the database's own, on all four forms;
// the reapply date is the device's date of the timestamp, never the UTC date cut from it.
{
  const web = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  for (const [name, t] of [
    ['web onboarding', web('app/onboarding/page.tsx')], ['web profile form', web('components/ProfileForm.tsx')],
    ['app onboarding', src('app/onboarding.tsx')], ['app profile form', src('components/ProfileForm.tsx')],
  ] as const) {
    assert.match(t, /latestAdultBirthDate\(\)/, `${name} uses the shared 18+ limit`);
    assert.doesNotMatch(t, /365\.25/, `${name}: no private approximation of 18 years`);
  }
  for (const [name, t] of [['web pending', web('app/pending/page.tsx')], ['app pending', src('app/pending.tsx')]] as const) {
    assert.doesNotMatch(t, /reapply_after\.slice\(0, 10\)/, `${name}: no UTC date cut from reapply_after`);
    assert.match(t, /localDateOf\(me\.reapply_after\)/, `${name} shows the device's date`);
  }
}
console.log('nativeParity (birth date limit and reapply date): all checks passed');
// Plan places (26 Dec, S28): Directions, Get a ride, Share My Date and the calendar name the city with its state or
// country through one helper (placeLine), on web and app alike; no plan card or calendar builds its own "place, city".
{
  const web = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  for (const [name, t] of [
    ['web plan card', web('components/PlanCard.tsx')], ['app plan card', src('components/PlanCard.tsx')],
    ['web calendar file', web('app/api/plans/[id]/calendar/route.ts')],
    ['shared plans', web('lib/plans.ts')], ['shared calendar', web('lib/calendar.ts')],
  ] as const) {
    assert.doesNotMatch(t, /\[\s*p(lan)?\.place\s*,\s*p(lan)?\.city\?\.name\s*\]/, `${name}: no bare "place, city" without its state or country`);
  }
  assert.match(web('lib/plans.ts'), /placeLine\(p\.place, p\.city\)/, 'plan links use placeLine');
  assert.match(web('lib/calendar.ts'), /placeLine\(p\.place, p\.city\)/, 'calendars use placeLine');
}
console.log('nativeParity (plan places with state or country): all checks passed');
// Calendar times (27 Dec, S31): the website's calendar file and the app's own event screen take the plan's moment from
// one helper (planInstants: clock time in the plan city's zone), so a calendar on home time shows the right hour.
{
  const cal = readFileSync(new URL('../../lib/calendar.ts', import.meta.url), 'utf8');
  const fn = (name: string) => cal.slice(cal.indexOf(`export function ${name}`), cal.indexOf('\n}\n', cal.indexOf(`export function ${name}`)));
  assert.match(fn('planIcs'), /planInstants\(p\)/, 'the calendar file uses the plan city’s real moment');
  assert.match(fn('planEvent'), /planInstants\(p\)/, 'the phone’s event screen uses the same moment');
  assert.match(src('components/PlanCard.tsx'), /planEvent\(plan, name\)/, 'app plan card adds the event from planEvent');
  assert.match(readFileSync(new URL('../../app/api/plans/[id]/calendar/route.ts', import.meta.url), 'utf8'), /timezone/, 'the calendar file reads the city’s zone');
}
console.log('nativeParity (calendar times in the plan city): all checks passed');
// Pasted schedules (28 Dec, S32): web and app read a pasted list with the one shared parser and offer only days from
// the member's own today, so a tour sheet pasted mid-tour never turns its past days into next year's stops.
{
  const web = readFileSync(new URL('../../components/PasteSchedule.tsx', import.meta.url), 'utf8');
  const app = src('components/PasteSchedule.tsx');
  for (const [name, t] of [['web', web], ['app', app]] as const) {
    assert.match(t, /import \{ parseSchedule[^}]*\} from '(@\/|(\.\.\/){3})lib\/parseSchedule'/, `${name} paste uses the shared parser`);
    assert.match(t, /parseSchedule\(text, cities, today\)\.filter\(\(l\) => l\.date && l\.date >= today\)/, `${name} paste offers only days from today`);
    assert.match(t, /localToday\(\)/, `${name} paste's today is the member's own date`);
  }
}
console.log('nativeParity (pasted schedules read as one route): all checks passed');
// Larger photos (31 Dec): on web and app, a Discover card, a profile, the Me photo and a Matches ring that fail to
// load show the letter (or the next photo) they show with no photo, through the one rule in lib/avatar.
{
  const web = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const pairs: [string, string, string][] = [
    ['Discover card', 'components/SwipeDeck.tsx', 'components/SwipeDeck.tsx'],
    ['profile', 'components/ProfileView.tsx', 'components/ProfileView.tsx'],
    ['Me photo', 'components/MeHero.tsx', 'app/settings.tsx'],
    ['Matches ring', 'app/(app)/matches/page.tsx', 'app/matches.tsx'],
  ];
  for (const [what, w, a] of pairs) {
    const tw = web(w), ta = src(a);
    assert.match(tw, /usePhotoFailed\(\)/, `web ${what} keeps failed photos`);
    assert.match(ta, /usePhotoFailed\(\)/, `app ${what} keeps failed photos`);
    const tags = (t: string, open: string) => t.split(open).slice(1).map((x) => x.slice(0, x.indexOf(' />')));
    const webImgs = tags(tw, '<img src={');
    assert.ok(webImgs.length > 0 && webImgs.every((i) => /\{\.\.\.watch\(/.test(i)), `web ${what}: every member photo reports a failure`);
    const appImgs = tags(ta, '<CachedPhoto uri={');
    assert.ok(appImgs.length > 0 && appImgs.every((i) => /onError=\{\(\) => fail\(/.test(i)), `app ${what}: every member photo reports a failure`);
  }
  assert.match(web('components/usePhotoFailed.ts'), /from '@\/lib\/avatar'/, 'web uses the shared rule');
  assert.match(src('lib/usePhotoFailed.ts'), /from '\.\.\/\.\.\/\.\.\/lib\/avatar'/, 'app uses the shared rule');
}
console.log('nativeParity (larger photos fall back when they fail to load): all checks passed');

// 31 Dec evening review: web and app say the same thing in the same situations.
{
  const web = (rel: string) => readFileSync(new URL('../../' + rel, import.meta.url), 'utf8');
  // A suspended or removed member is sent to account review from the waiting screen, on both.
  for (const [what, t] of [['web', web('app/pending/page.tsx')], ['app', src('app/pending.tsx')]] as const) {
    assert.match(t, /status === 'suspended' \|\| p\.status === 'removed'\) return router\.replace\('\/account-review'\)/, `${what} waiting screen sends suspended/removed members to account review`);
  }
  // The waiting screen can be left: sign out on both, and the contact address from lib/legal on the web.
  assert.match(web('app/pending/page.tsx'), /<SignOutButton \/>/, 'web waiting screen has Sign out');
  assert.match(src('app/pending.tsx'), /signOutHere\(\)/, 'app waiting screen has Sign out');
  assert.doesNotMatch(web('app/pending/page.tsx'), /hello@offdaydating\.com/, 'web waiting screen uses CONTACT_EMAIL');
  // A failed Messages load is an error on both, never "No matches yet".
  assert.match(web('app/(app)/matches/page.tsx'), /\{ data, error \}, \{ data: notes \}\][\s\S]{0,200}if \(error\) \{ setLoadErr\(/, 'web Messages shows a load error');
  assert.match(src('app/matches.tsx'), /if \(e\) \{ setError\('Could not load your matches/, 'app Messages shows a load error');
  // A refused like or pass explains the daily limit in Discover, as Crossroads does.
  for (const [what, t] of [['web', web('app/(app)/discover/page.tsx')], ['app', src('app/discover.tsx')]] as const) {
    assert.match(t, /setError\(limitMessage\(res\.error\) \?\?/, `${what} Discover explains the limit`);
  }
  // The ended chat's safety line comes from lib/emergency on both, never written by hand.
  for (const [what, t] of [['web', web('app/(app)/matches/[id]/page.tsx')], ['app', src('app/chat/[id].tsx')]] as const) {
    assert.match(t, /Reporting also blocks them\. \{dangerLine\(\)\}/, `${what} ended chat uses dangerLine`);
    assert.doesNotMatch(t, /\(911 in the US\)/, `${what} ended chat has no hand-written emergency line`);
  }
  // Crossroads' line under a city: one shared helper (the app showed "GB" where the web said "United Kingdom").
  assert.match(web('app/(app)/crossroads/page.tsx'), /\{regionLine\(r\)\}/, 'web Crossroads uses regionLine');
  assert.match(src('app/index.tsx'), /\{regionLine\(r\)\}/, 'app Crossroads uses regionLine');
  assert.doesNotMatch(src('app/index.tsx'), /r\.region \?\? r\.country : r\.country/, 'no bare country code in the app');
  // The "more stops have nobody yet" footer offers Edit my route on both.
  assert.match(src('app/index.tsx'), /nobody yet\. They fill in as more people add their schedules\.<\/Text>\s*<Press onPress=\{\(\) => router\.push\('\/route'\)\}/, 'app Crossroads footer links to the route');
}
console.log('nativeParity (31 Dec review: waiting screen, Messages error, Discover limit, ended chat, Crossroads): all checks passed');

// 1 Jan: Cancel plan is a busy button on both (it was a plain button in the app: no progress, could be sent twice).
{
  const web = (rel: string) => readFileSync(new URL('../../' + rel, import.meta.url), 'utf8');
  assert.match(web('components/PlanCard.tsx'), /<ActionButton className="plan-cancel" onAction=\{\(\) => respond\('cancelled'\)\}>Cancel plan<\/ActionButton>/, 'web Cancel plan uses ActionButton');
  assert.match(src('components/PlanCard.tsx'), /<ActionButton label="Cancel plan" variant="link" onAction=\{\(\) => respond\('cancelled'\)\}/, 'app Cancel plan uses ActionButton');
  assert.doesNotMatch(src('components/PlanCard.tsx'), /<Press onPress=\{\(\) => respond\(/, 'app: no plan answer on a plain Press');
  assert.match(src('components/ActionButton.tsx'), /if \(isBusy\(ph\.current\)\) return;/, 'app button ignores taps while saving');
}
console.log('nativeParity (Cancel plan is a busy button on web and app): all checks passed');
