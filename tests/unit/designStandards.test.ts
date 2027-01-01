// Guards for docs/DESIGN-STANDARDS.md (Aubrey, 18 Dec 2026): permanent product standards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { matchLine, dateline, DAY_IDEAS } from '../../lib/overlap';

const files = (d: string, ext: RegExp): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'node_modules' ? [] : files(p, ext)) : ext.test(f) ? [p] : []; });

test('match wording is true: "both off" only when both are off', () => {
  assert.equal(matchLine('off', 'off', 'Denver', '2026-12-19'), 'Looks like you’re both off Saturday in Denver.');
  assert.doesNotMatch(matchLine('off', 'show', 'Denver', '2026-12-19'), /both off/i);
  assert.match(matchLine('off', 'show', 'Denver', '2026-12-19'), /You cross paths in Denver on Saturday\. You’re off · they’re working\./);
  assert.doesNotMatch(matchLine('show', 'off', 'Denver', '2026-12-19'), /both off/i);
  assert.doesNotMatch(matchLine(undefined, undefined, 'Denver', '2026-12-19'), /both off/i);
  assert.equal(matchLine('off', 'off', null, null), 'You can message each other now.');
});

test('"both off" sentences are written only in the shared wording file', () => {
  const src = [...files('mobile/src', /\.tsx?$/), ...files('components', /\.tsx?$/), ...files('app', /\.tsx?$/)];
  for (const f of src) assert.doesNotMatch(readFileSync(f, 'utf8'), /Looks like you(’|')re both off/, `${f}: use matchLine() from lib/overlap.ts`);
});

test('dateline and day ideas', () => {
  assert.equal(dateline('2026-12-19', '2026-12-17'), 'SAT, DEC 19 · IN 2 DAYS');
  assert.equal(dateline('2026-12-17', '2026-12-17'), 'THU, DEC 17 · TODAY');
  assert.deepEqual([...DAY_IDEAS], ['Coffee', 'A walk', 'Food', 'Live music']);
});

test('one colour system: cobalt, navy and warm white on both platforms', () => {
  const css = readFileSync('app/styles/base.css', 'utf8');
  for (const [k, v] of [['blue', '#2944e6'], ['navy', '#111a33'], ['page', '#f7f5f1']]) assert.match(css, new RegExp(`--${k}: ${v};`), `web --${k}`);
  const tokens = readFileSync('mobile/src/lib/motionTokens.ts', 'utf8');
  for (const v of ['#2944e6', '#111a33', '#f7f5f1']) assert.ok(tokens.includes(`'${v}'`), `app token ${v}`);
});

test('Fraunces stays out of Messages (familiar, functional); only the screen title uses it (Aubrey, 23 Dec)', () => {
  const chat = ['mobile/src/app/chat/[id].tsx', 'app/styles/chat.css'];
  for (const f of chat) { const s = readFileSync(f, 'utf8'); assert.doesNotMatch(s, /Fraunces|F\.display|var\(--display\)/, `${f}: no display face in a conversation`); }
  // The Messages list: the screen title follows the approved title treatment; rows, names and previews stay sans.
  const app = readFileSync('mobile/src/app/matches.tsx', 'utf8').split('\n').filter((l) => /F\.display/.test(l));
  assert.ok(app.length === 1 && /^\s*h1:/.test(app[0]), 'app Messages: Fraunces only on the screen title');
  const web = readFileSync('app/styles/matches.css', 'utf8').split('\n').filter((l) => /var\(--display\)/.test(l));
  assert.ok(web.length === 1 && /^\.screen-title/.test(web[0]), 'web Messages: Fraunces only on the screen title');
});

// Profile stage 4: calendar-style day blocks
{
  const { dayParts } = await import('../../lib/format');
  assert.deepEqual(dayParts('2026-12-19'), { dow: 'SAT', day: '19' });
  assert.deepEqual(dayParts('2027-01-03'), { dow: 'SUN', day: '3' });
}

test('no member-facing "Verified" badge: the product says "Work checked" (audit D1, 23 Dec)', () => {
  const files = ['app/safety/page.tsx', 'app/terms/page.tsx', 'app/(open)/me/profile/MeProfileClient.tsx', 'app/(app)/me/page.tsx', 'mobile/src/app/me/profile.tsx', 'app/privacy/page.tsx'];
  for (const f of files) { const s = readFileSync(f, 'utf8'); assert.doesNotMatch(s, /Verified[^a-z]*badge|Not yet verified|get a badge/i, `${f}: retired "Verified" badge wording`); }
});

test('the app shows the approved logo image, not a typed "Off Day" wordmark (audit D6, 23 Dec)', () => {
  for (const f of ['mobile/src/app/sign-in.tsx', 'mobile/src/app/onboarding.tsx', 'mobile/src/app/pending.tsx', 'mobile/src/app/account-review.tsx']) {
    const s = readFileSync(f, 'utf8');
    assert.match(s, /source=\{WORDMARK(_WHITE)?\}/, `${f} should show the logo`);
    assert.match(s, /accessibilityLabel="Off Day Dating"/, `${f}: the logo needs a screen-reader name`);
    assert.doesNotMatch(s, />Off Day<\/Text>/, `${f} still types the wordmark`);
  }
  assert.equal(readFileSync('mobile/assets/brand/wordmark.png').equals(readFileSync('public/brand/wordmark.png')), true, 'app logo must be the website file');
  assert.equal(readFileSync('mobile/assets/brand/wordmark-white.png').equals(readFileSync('public/brand/wordmark-white.png')), true, 'white logo must be the website file');
});

test('Android scrolling screens keep content out from under the status bar (audit D3)', () => {
  for (const f of ['mobile/src/app/index.tsx', 'mobile/src/app/matches.tsx', 'mobile/src/app/settings.tsx', 'mobile/src/app/onboarding.tsx'])
    assert.match(readFileSync(f, 'utf8'), /<StatusScrim \/>/, `${f} needs the status-bar strip`);
});

test('switches are visible when off: no hairline-coloured track (audit U7)', () => {
  for (const f of ['mobile/src/components/ProfileForm.tsx', 'mobile/src/components/PasteSchedule.tsx', 'mobile/src/app/settings.tsx'])
    assert.doesNotMatch(readFileSync(f, 'utf8'), /false: C\.line/, `${f}: off track must use C.switchOff`);
});

test('chat shortcuts hide while the keyboard is open, Share My Date stays in the menu (U6, approved 23 Dec)', () => {
  const s = readFileSync('mobile/src/app/chat/[id].tsx', 'utf8');
  assert.match(s, /\{!kbOpen && shared\.length > 0 && <View style=\{s\.chatbar\}/);
  assert.match(s, /onShareDate=\{shareDate\}/, 'Share My Date must stay reachable from the ⋯ menu');
  // 1 Jan (approved): Plan our off day is the one shortcut; Share My Date moved onto the accepted plan as "Share with a friend".
  for (const f of ['mobile/src/app/chat/[id].tsx', 'app/(app)/matches/[id]/page.tsx'])
    assert.ok(!/onClick=\{shareDate\}>Share My Date|onPress=\{shareDate\}[^\n]*Share My Date/.test(readFileSync(f, 'utf8')), `${f}: no Share My Date in the shortcut row`);
  for (const f of ['mobile/src/components/PlanCard.tsx', 'components/PlanCard.tsx'])
    assert.ok(readFileSync(f, 'utf8').includes('Share with a friend'), `${f}: the accepted plan offers Share with a friend`);
});

test('U1/U2 (approved 23 Dec): sign-in hero and Fraunces titles on the first screens', () => {
  const sign = readFileSync('mobile/src/app/sign-in.tsx', 'utf8');
  assert.match(sign, /LinearGradient/, 'sign-in keeps the blue hero');
  assert.match(sign, /\{!kb && <Text style=\{s\.h1\}>/, 'the headline steps aside while typing so the code box stays above the keyboard');
  for (const f of ['mobile/src/app/onboarding.tsx', 'mobile/src/app/pending.tsx'])
    assert.match(readFileSync(f, 'utf8'), /h1: \{ fontFamily: F\.display/, `${f}: screen titles in Fraunces`);
});
