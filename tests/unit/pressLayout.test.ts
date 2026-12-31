// Press keeps fixed-size buttons their drawn shape and lets full-width buttons fill (31 Dec).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldGrowInner } from '../../mobile/src/lib/pressLayout';

// The Crossroads Like button: 44 × 44 and round. It must not grow into a capsule beside a taller row.
assert.equal(shouldGrowInner({ width: 44 }, { height: 44, borderRadius: 22 }), false, 'a round button keeps its height');
// Full-width and flex buttons still fill what they are given.
assert.equal(shouldGrowInner({ width: '100%' }, {}), true, 'a full-width button fills its width');
assert.equal(shouldGrowInner({ flex: 1 }, { paddingVertical: 10 }), true, 'a flex button (Crossroads person, segmented control) fills');
assert.equal(shouldGrowInner({ alignSelf: 'stretch' }, {}), true, 'a stretched button fills');
assert.equal(shouldGrowInner({}, { height: 50 }), false, 'a button with no width rule does not grow');
const press = readFileSync(new URL('../../mobile/src/components/Press.tsx', import.meta.url), 'utf8');
assert.match(press, /if \(shouldGrowInner\(outer, inner\)\) inner\.flexGrow = 1/, 'Press uses the shared rule');
assert.match(press, /else if \(inner\.height !== undefined\) outer\.justifyContent = 'center'/, 'a fixed shape in a taller space is centred, not pinned to the top');
console.log('pressLayout: all checks passed');
