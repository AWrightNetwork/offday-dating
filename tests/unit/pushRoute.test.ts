import { strict as assert } from 'node:assert';
import { routeForPush } from '../../mobile/src/lib/pushRoute.ts';

// Tapping a push on the phone opens the app's own screen for the website path the server sends.
assert.equal(routeForPush('/matches/1234'), '/chat/1234');
assert.equal(routeForPush('/matches/7b1c2d3e-0000-4000-8000-00000000abcd'), '/chat/7b1c2d3e-0000-4000-8000-00000000abcd');
assert.equal(routeForPush('/crossroads'), '/');
assert.equal(routeForPush('/me'), '/settings');
assert.equal(routeForPush('/admin'), null, 'admin is website only');
assert.equal(routeForPush('/matches/../../evil'), null);
assert.equal(routeForPush('https://evil.example/matches/1'), null);
assert.equal(routeForPush(undefined), null);
assert.equal(routeForPush(42), null);
console.log('pushRoute: all checks passed');
