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
  assert.ok(d.includes('picks[top.id]') && !d.includes('yes.theirs'), `${side}: Discover shows shared picks only`);
  assert.ok(r(cross).includes('crossroadsIdea('), `${side}: Crossroads idea line`);
  assert.ok(r(picker).includes('YES_MAX'), `${side}: five at most`);
}
// Pre-filled plan (approved 1 Jan): offered inside Plan our off day only, the sender chooses, time and place stay empty,
// nothing is sent by the idea itself.
for (const [side, sheet, chat] of [['web', 'components/PlanSheet.tsx', 'app/(app)/matches/[id]/page.tsx'], ['app', 'mobile/src/components/PlanSheet.tsx', 'mobile/src/app/chat/[id].tsx']] as const) {
  const t = r(sheet);
  assert.ok(t.includes('AN IDEA FROM WHAT YOU BOTH SAID') && t.includes('Use this idea') && t.includes('Start blank'), `${side}: the idea is a choice`);
  assert.ok(t.includes('!counter && !ideaGone && ideas[0] && first'), `${side}: only with a shared day and a shared pick, never on Suggest another time`);
  const use = t.slice(t.indexOf('Use this idea') - 260, t.indexOf('Use this idea'));
  assert.ok(!/rpc\(|setTime|setPlace|setSlot/.test(use), `${side}: using the idea sends nothing and leaves time and place to the sender`);
  assert.ok(r(chat).includes('ideas={ideas}'), `${side}: the chat passes genuine shared picks`);
}
console.log('yesParity: all checks passed');
