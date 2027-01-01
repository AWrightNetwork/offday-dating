// Like with a note (prototype): the website has the same experience as the app (Aubrey, 1 Jan 2027): reply sheet,
// incoming note on the profile and the Discover card, note senders first, and the "<name>'s note to you" label.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
for (const [side, sheet, view, deck, disc, prof] of [
  ['web', 'components/NoteSheet.tsx', 'components/ProfileView.tsx', 'components/SwipeDeck.tsx', 'app/(app)/discover/page.tsx', 'app/(app)/people/[id]/page.tsx'],
  ['app', 'mobile/src/components/NoteSheet.tsx', 'mobile/src/components/ProfileView.tsx', 'mobile/src/components/SwipeDeck.tsx', 'mobile/src/app/discover.tsx', 'mobile/src/app/people/[id].tsx'],
] as const) {
  assert.ok(r(sheet).includes("rpc('like_with_note'") && r(sheet).includes('Send like with note'), `${side}: the sheet sends the note`);
  assert.ok(r(view).includes('’S NOTE TO YOU') && !r(view).includes('REPLIED TO YOUR'), `${side}: profile label reads "<name>'s note to you"`);
  assert.ok(r(view).includes('Reply to this'), `${side}: Reply to this under the answer`);
  assert.ok(r(deck).includes('’S NOTE TO YOU'), `${side}: the card shows the note`);
  assert.ok(r(disc).includes("rpc('my_notes')") && r(disc).includes('notesFirst('), `${side}: note senders first`);
  assert.ok(r(prof).includes("rpc('my_notes')") && r(prof).includes('You sent ${card.first_name} a note'), `${side}: profile shows the incoming note and the sent state`);
}
// An ordinary like stays one tap (Aubrey, 1 Jan): Like calls like_member directly, never opens the note sheet,
// and the Discover deck has no note step. The note is only offered under the answer, as "Reply to this".
for (const p of ['app/(app)/people/[id]/page.tsx', 'mobile/src/app/people/[id].tsx']) {
  const t = r(p);
  const like = t.slice(t.indexOf('async function like('), t.indexOf('async function like(') + 400);
  assert.ok(like.includes("rpc('like_member'") && !like.includes('setNoteOpen'), `${p}: Like is one tap`);
}
for (const p of ['components/SwipeDeck.tsx', 'mobile/src/components/SwipeDeck.tsx', 'app/(app)/discover/page.tsx', 'mobile/src/app/discover.tsx'])
  assert.ok(!r(p).includes('NoteSheet') && !r(p).includes('like_with_note'), `${p}: no note step when swiping`);
// When a note started the match, the action opens the chat (approved 1 Jan); "based in" steps aside when a note leads the card.
for (const p of ['mobile/src/components/MatchScreen.tsx', 'components/MatchScreen.tsx'])
  assert.ok(r(p).includes("'Open your chat'") && r(p).includes('replied to your perfect off day'), `${p}: Open your chat after a note`);
for (const p of ['mobile/src/components/SwipeDeck.tsx', 'components/SwipeDeck.tsx'])
  assert.ok(r(p).includes('top.home_city && !notes[top.id]'), `${p}: no "based in" when the note leads`);
console.log('noteParity: all checks passed');
