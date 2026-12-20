import assert from 'node:assert/strict';
import { isSmallScreen, layerFor, photoFit, stepPhoto } from '../../lib/discoverPhoto';

assert.equal(photoFit(3, 4), 'fill', '3:4 fills');
assert.equal(photoFit(9, 16), 'fill', '9:16 fills');
assert.equal(photoFit(4, 5), 'fill', '4:5 fills');
assert.equal(photoFit(1, 1), 'card', 'square is a card');
assert.equal(photoFit(4, 3), 'card', 'landscape is a card');
assert.equal(photoFit(0, 0), 'fill', 'unknown shape fills');
assert.equal(isSmallScreen(667), true); assert.equal(isSmallScreen(844), false);
assert.equal(layerFor(0, true), 'identity'); assert.equal(layerFor(1, true), 'cross'); assert.equal(layerFor(1, false), 'name'); assert.equal(layerFor(2, true), 'name');
assert.equal(stepPhoto(0, 3, 300, 390), 1, 'right side goes forward');
assert.equal(stepPhoto(1, 3, 50, 390), 0, 'left side goes back');
assert.equal(stepPhoto(2, 3, 300, 390), 2, 'stays on the last photo');
assert.equal(stepPhoto(0, 1, 300, 390), 0, 'one photo: nothing to step');
console.log('discoverPhoto: all checks passed');
