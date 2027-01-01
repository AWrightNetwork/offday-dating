// Say yes to (development): the same experience on web and app, placed as approved (Aubrey, 1 Jan 2027).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
for (const [side, onb, editor, view, deck, cross, picker] of [
  ['web', 'app/onboarding/page.tsx', 'app/(open)/me/profile/MeProfileClient.tsx', 'components/ProfileView.tsx', 'components/SwipeDeck.tsx', 'app/(app)/crossroads/page.tsx', 'components/YesPicker.tsx'],
  ['app', 'mobile/src/app/onboarding.tsx', 'mobile/src/app/me/profile.tsx', 'mobile/src/components/ProfileView.tsx', 'mobile/src/components/SwipeDeck.tsx', 'mobile/src/app/index.tsx', 'mobile/src/components/YesPicker.tsx'],
] as const) {
  const o = r(onb);
  assert.ok(o.includes('What would you say yes to on an off day?') && o.includes('Skip for now') && o.includes('OPTIONAL'), `${side}: optional setup screen with Skip`);
  assert.ok(o.indexOf('Skip for now') < o.indexOf('<YesPicker'), `${side}: Skip is visible before the choices`);
  assert.ok(r(editor).includes('<YesEditor'), `${side}: editable in Edit profile`);
  assert.ok(r(view).includes('SAYS YES TO') && r(view).includes('yes.shared.includes'), `${side}: profile shows all picks, shared highlighted`);
  const d = r(deck);
  assert.ok(d.includes('shared[top.id]') && !d.includes('yes.theirs'), `${side}: Discover shows shared picks only`);
  assert.ok(r(cross).includes('crossroadsIdea('), `${side}: Crossroads idea line`);
  assert.ok(r(picker).includes('YES_MAX'), `${side}: five at most`);
}
console.log('yesParity: all checks passed');
