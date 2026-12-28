import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { crossSite } from '../../lib/sameOrigin.ts';

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });
const url = 'https://app.offdaydating.com/api/account/delete';

// Our own pages.
assert.equal(crossSite(h({ origin: 'https://app.offdaydating.com' }), url), false);
assert.equal(crossSite(h({ origin: 'https://app.offdaydating.com', 'sec-fetch-site': 'same-origin' }), url), false);
assert.equal(crossSite(h({ origin: 'http://localhost:3000' }), 'http://localhost:3000/api/account/delete'), false);
// Another site, or a port or scheme trick on the same name.
assert.equal(crossSite(h({ origin: 'https://evil.example' }), url), true);
assert.equal(crossSite(h({ origin: 'https://app.offdaydating.com.evil.example' }), url), true);
assert.equal(crossSite(h({ origin: 'https://app.offdaydating.com:8443' }), url), true);
// "null" and garbage used to throw (a 500); now they are refused.
assert.equal(crossSite(h({ origin: 'null' }), url), true);
assert.equal(crossSite(h({ origin: 'not a url' }), url), true);
assert.equal(crossSite(h({ origin: '' }), url), true);
// No Origin: trust the browser's own Sec-Fetch-Site; nothing at all (a script) is left to the sign-in check.
assert.equal(crossSite(h({ 'sec-fetch-site': 'cross-site' }), url), true);
assert.equal(crossSite(h({ 'sec-fetch-site': 'same-origin' }), url), false);
assert.equal(crossSite(h({ 'sec-fetch-site': 'none' }), url), false);
assert.equal(crossSite(h({}), url), false);

// Every route handler that changes something with a member's cookie must use the check. Routes that take no cookie
// are listed with their reason (push dispatch: called by the database; sign-in failure: public, capped in the database).
const noCookie: Record<string, string> = {
  'app/api/push/dispatch/route.ts': 'called by the database, not a browser',
  'app/api/security/signin-failed/route.ts': 'public by design; writes are capped in the database (S33)',
};
const root = new URL('../../', import.meta.url).pathname;
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : /route\.ts$/.test(f) ? [p] : [];
});
const routes = walk(join(root, 'app')).map((p) => p.slice(root.length));
let checked = 0;
for (const r of routes) {
  const src = readFileSync(join(root, r), 'utf8');
  if (!/export async function (POST|PUT|PATCH|DELETE)\b/.test(src)) continue;
  if (noCookie[r]) continue;
  assert.match(src, /crossSite\(req\.headers, req\.url\)/, `${r} changes something with a cookie but has no crossSite check`);
  assert.doesNotMatch(src, /new URL\(origin\)/, `${r} parses Origin by hand (throws on "null")`);
  checked++;
}
assert.ok(checked >= 2, 'account delete and the city import are checked');
console.log(`sameOrigin: all checks passed (${checked} cookie routes)`);
