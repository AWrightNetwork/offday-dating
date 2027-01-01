// Snooze is a break (31 Dec): Discover and Crossroads say so on web and app, with the way back; same words in Privacy.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
for (const [p, where] of [['app/(app)/crossroads/page.tsx', 'Crossroads'], ['app/(app)/discover/page.tsx', 'Discover'],
  ['mobile/src/app/index.tsx', 'Crossroads'], ['mobile/src/app/discover.tsx', 'Discover']] as const) {
  assert.match(r(p), new RegExp(`if \\(snoozed\\) return <Break(Card|Screen) where="${where}"`), `${p}: shows the break while snoozed`);
}
for (const p of ['components/BreakCard.tsx', 'mobile/src/components/BreakScreen.tsx']) {
  const t = r(p);
  assert.match(t, /You[’']re taking a break|You&apos;re taking a break/, `${p}: says it's a break`);
  assert.match(t, /Your matches and chats are still here/, `${p}: matches and chats stay`);
  assert.match(t, /update\(\{ snoozed: false \}\)/, `${p}: End my break turns snooze off`);
  assert.match(t, /Go to Messages/, `${p}: a way to the chats`);
}
for (const p of ['components/DiscretionForm.tsx', 'mobile/src/app/me/privacy.tsx']) {
  assert.match(r(p), /title="Take a break" sub="Snooze: you’re hidden and Discover and Crossroads pause\. Your matches and chats stay\. Turn it off any time\."/, `${p}: same words on web and app`);
}
console.log('snoozeBreak: all checks passed');
