import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { expoPushUrl, expoReceiptsUrl, EXPO_PUSH } from '../../lib/pushUrl.ts';

// Phone pushes go to Expo unless a test points them at a local stand-in; nothing else is accepted.
assert.equal(expoPushUrl(undefined), EXPO_PUSH);
assert.equal(expoPushUrl(''), EXPO_PUSH);
assert.equal(expoPushUrl('http://localhost:4555/send'), 'http://localhost:4555/send');
assert.equal(expoPushUrl('http://127.0.0.1:4555/'), 'http://127.0.0.1:4555/');
assert.equal(expoPushUrl('https://evil.example/collect'), EXPO_PUSH, 'no outside address');
assert.equal(expoPushUrl('http://localhost.evil.example/'), EXPO_PUSH, 'no look-alike host');
assert.equal(expoPushUrl('file:///etc/passwd'), EXPO_PUSH);
assert.equal(expoPushUrl('not a url'), EXPO_PUSH);

// Receipts are read from the same place, and the same rule keeps them from going anywhere else.
assert.equal(expoReceiptsUrl(undefined), 'https://exp.host/--/api/v2/push/getReceipts');
assert.equal(expoReceiptsUrl('http://127.0.0.1:4555/send'), 'http://127.0.0.1:4555/getReceipts');
assert.equal(expoReceiptsUrl('http://localhost:4555/'), 'http://localhost:4555/getReceipts');
assert.equal(expoReceiptsUrl('https://evil.example/send'), 'https://exp.host/--/api/v2/push/getReceipts', 'no outside address');

// The dispatch route uses it for phones and still forgets phones Expo reports as gone.
const route = readFileSync(new URL('../../app/api/push/dispatch/route.ts', import.meta.url), 'utf8');
assert.match(route, /fetch\(expoPushUrl\(\)/);
assert.doesNotMatch(route, /fetch\('https:\/\/exp\.host/);
assert.match(route, /DeviceNotRegistered/);
console.log('pushUrl: ok');
