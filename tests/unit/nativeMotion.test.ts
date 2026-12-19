// Native and web share one motion language (approved 1 Dec 2026). Fails if mobile/src/lib/motionTokens.ts drifts
// from app/styles/motion.css or the brand colours in app/styles/base.css.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as N from '../../mobile/src/lib/motionTokens.ts';
import { SLOW_AFTER_MS, DONE_FOR_MS, FAILED_FOR_MS } from '../../lib/actionState.ts';

const css = readFileSync(new URL('../../app/styles/motion.css', import.meta.url), 'utf8');
const base = readFileSync(new URL('../../app/styles/base.css', import.meta.url), 'utf8');
const ms = (name: string) => Number(css.match(new RegExp(`--${name}:\\s*(\\d+)ms`))![1]);
const bez = (name: string) => css.match(new RegExp(`--${name}:\\s*cubic-bezier\\(([^)]+)\\)`))![1].split(',').map(Number);
const col = (name: string) => base.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))![1].toLowerCase();

assert.equal(N.T_INSTANT, ms('t-instant'), 'press feedback duration');
assert.equal(N.T_QUICK, ms('t-quick'), 'quick duration');
assert.equal(N.T_MOVE, ms('t-move'), 'move duration');
assert.deepEqual([...N.EASE_ENTER], bez('ease-enter'));
assert.deepEqual([...N.EASE_MOVE], bez('ease-move'));
assert.deepEqual([...N.EASE_EXIT], bez('ease-exit'));
assert.ok(css.includes(`scale(${String(N.PRESS_SCALE).replace(/^0/, '')})`), 'press scale 0.96');
assert.ok(css.includes(`brightness(${String(N.REDUCED_PRESS_DIM).replace(/^0/, '')})`), 'reduced-motion press dim');
assert.ok(css.includes(`translateX(-${N.SHAKE_PX}px)`) && css.includes(`shake .${N.SHAKE_MS / 10}s`), 'failure shake');
assert.ok(N.T_REDUCED_FADE <= 120, 'reduced motion fades are 120 ms or less');
assert.equal(N.MIN_TAP, 44);
for (const [k, v] of [['bg', 'bg'], ['page', 'page'], ['soft', 'soft'], ['navy', 'navy'], ['ink', 'ink'], ['mute', 'mute'], ['line', 'line'], ['tint', 'tint'], ['blue', 'blue'], ['blueInk', 'blue-ink']] as const)
  assert.equal(N.C[k], col(v), `colour ${k}`);
// The button timings come from the same file on both platforms.
assert.deepEqual([SLOW_AFTER_MS, DONE_FOR_MS, FAILED_FOR_MS], [300, 1100, 600]);
console.log('nativeMotion: all checks passed');
