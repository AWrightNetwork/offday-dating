import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedStep, stepValue } from '../../lib/onboardingStep';

const A = '0b6a3c1e-1111-4a4a-9a9a-aaaaaaaaaaaa';
const B = '7f2d9e40-2222-4b4b-8b8b-bbbbbbbbbbbb';

test('the saved setup step belongs to the member who saved it', () => {
  assert.equal(savedStep(stepValue(A, 3), A), 3, 'the same member resumes at their step');
  assert.ok(Number.isNaN(savedStep(stepValue(A, 3), B)), 'a second account on the same device is not taken into it');
  assert.equal(savedStep(stepValue(A, 0), A), 0);
});

test('anything else reads as not mid-setup', () => {
  for (const raw of [null, undefined, '', '3', ':3', `${A}:`, `${A}:x`, `${A}:-1`, `${A}:2.5`, `${A}3`]) {
    assert.ok(Number.isNaN(savedStep(raw, A)), `${String(raw)} is not a saved step`);
  }
  assert.ok(Number.isNaN(savedStep(stepValue(A, 2), null)), 'no member, no step');
});
