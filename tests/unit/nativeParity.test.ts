// Design consistency between web and native (approved 1 Dec 2026 motion review; Dating first; Work checked model).
// Native must use the web's shared logic, never a copy, and must not reintroduce retired wording.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../mobile/src/', import.meta.url).pathname;
const files: string[] = [];
(function walk(d: string) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && files.push(p); } })(root);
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
