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
console.log('noteParity: all checks passed');
