import { strict as assert } from 'node:assert';
import { routeForPush, pushTapHandler } from '../../mobile/src/lib/pushRoute.ts';

// Tapping a push on the phone opens the app's own screen for the website path the server sends.
assert.equal(routeForPush('/matches/1234'), '/chat/1234');
assert.equal(routeForPush('/matches/7b1c2d3e-0000-4000-8000-00000000abcd'), '/chat/7b1c2d3e-0000-4000-8000-00000000abcd');
assert.equal(routeForPush('/crossroads'), '/');
assert.equal(routeForPush('/me'), '/settings');
assert.equal(routeForPush('/discover'), '/discover', 'a note push opens Discover, where notes come first');
assert.equal(routeForPush('/admin'), null, 'admin is website only');
assert.equal(routeForPush('/matches/../../evil'), null);
assert.equal(routeForPush('https://evil.example/matches/1'), null);
assert.equal(routeForPush(undefined), null);
assert.equal(routeForPush(42), null);

// One tap opens its screen once (26 Dec pm): at launch the last tap and the tap listener can both report the same
// notification, which stacked the chat twice.
{
  const opened: string[] = [];
  const handle = pushTapHandler((to) => opened.push(to));
  const tap = (id: string, url: unknown) => ({ notification: { request: { identifier: id, content: { data: { url } } } } });
  handle(tap('n1', '/matches/abc'));
  handle(tap('n1', '/matches/abc'));          // the same tap again (launch + listener)
  assert.deepEqual(opened, ['/chat/abc']);
  handle(tap('n2', '/matches/abc'));          // a new notification about the same chat still opens it
  handle(tap('n3', '/admin'));                // website-only: nothing
  handle(null); handle(undefined);
  handle({ notification: { request: { identifier: '', content: { data: null } } } });
  assert.deepEqual(opened, ['/chat/abc', '/chat/abc']);
}
console.log('pushRoute: all checks passed');
