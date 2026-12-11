import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { bearerToken } from '../../lib/bearer.ts';

assert.equal(bearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
assert.equal(bearerToken('bearer abc'), null, 'scheme is case-sensitive, as sent by the app');
assert.equal(bearerToken('Bearer '), null);
assert.equal(bearerToken('Basic abc'), null);
assert.equal(bearerToken('Bearer abc def'), null, 'no spaces inside a token');
assert.equal(bearerToken(null), null);
assert.equal(bearerToken(undefined), null);

// The delete endpoint still refuses anyone not signed in, checks the token with Supabase (never trusts it unread),
// removes photo files first, then the auth user (every member table cascades), and is reachable without a cookie.
const route = readFileSync(new URL('../../app/api/account/delete/route.ts', import.meta.url), 'utf8');
assert.match(route, /auth\.getUser\(bearer\)/);
assert.match(route, /status: 401/);
assert.ok(route.indexOf("storage.from('photos')") < route.indexOf('deleteUser'), 'photos are removed before the user');
const mw = readFileSync(new URL('../../middleware.ts', import.meta.url), 'utf8');
assert.match(mw, /'\/api\/account\/delete'/);
console.log('bearer + account delete: all checks passed');
