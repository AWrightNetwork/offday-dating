// Audit D2 (23 Dec): option chips must keep their selected/checked state for screen readers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pressA11yState } from '../../mobile/src/lib/a11yState.ts';

assert.deepEqual(pressA11yState({ checked: true }, false, false), { checked: true, disabled: false, busy: false });
assert.deepEqual(pressA11yState({ selected: true }, false, false), { selected: true, disabled: false, busy: false });
assert.equal(pressA11yState({ selected: false }, true, false).disabled, true);
assert.equal(pressA11yState({ disabled: true }, false, false).disabled, true);
assert.equal(pressA11yState(undefined, false, true).busy, true);
// The shared button passes the caller's state through, never a fixed object.
const press = readFileSync('mobile/src/components/Press.tsx', 'utf8');
assert.match(press, /accessibilityState=\{pressA11yState\(rest\.accessibilityState/);
assert.doesNotMatch(press, /accessibilityState=\{\{ disabled: !!rest\.disabled, busy: !!busy \}\}/);
console.log('a11yState: ok');
