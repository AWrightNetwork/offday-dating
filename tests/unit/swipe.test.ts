import assert from 'node:assert/strict';
import { follow, verdict, tilt } from '../../lib/swipe.ts';

const W = 360;
// A slow drag past 35% counts; short of it springs back
assert.equal(verdict(130, 0.1, W), 'like');
assert.equal(verdict(-130, -0.1, W), 'pass');
assert.equal(verdict(100, 0.1, W), null);
// A quick flick counts even when short, but not a tiny twitch or a flick back toward the middle
assert.equal(verdict(60, 0.9, W), 'like');
assert.equal(verdict(-60, -0.9, W), 'pass');
assert.equal(verdict(15, 2, W), null);
assert.equal(verdict(80, -0.9, W), null);
// The card follows the finger 1:1 up to 40%, then at half speed
assert.equal(follow(100, W), 100);
assert.equal(follow(144, W), 144);
assert.equal(follow(244, W), 194);
assert.equal(follow(-244, W), -194);
// Half the old tilt: 100 px of drag is 2.5 degrees
assert.equal(tilt(100), 2.5);
console.log('swipe: all checks passed');
