// W2 release order check: the website part of W2 (phone sending) must be safe on a database with or without W2.
// Run against a private local backend and the website it builds; refuses any non-local address.
// Phase "before": website deployed first, W2 not yet in the database. Phase "after-rollback": W2 rolled back, website
// kept. In both, the website must answer a real notification normally (200, ok), send nothing to phones, never call
// Expo, and mark the notification pushed once. Run: PHASE=before|after-rollback SUPABASE_URL=… SUPABASE_ANON_KEY=…
// SUPABASE_SERVICE_ROLE_KEY=… SITE_URL=http://localhost:3000 EXPO_STAND_IN_PORT=4555 node tests/e2e/w2-order.test.mjs
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.SUPABASE_URL, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY, SITE = process.env.SITE_URL;
const PORT = Number(process.env.EXPO_STAND_IN_PORT ?? 4555), PHASE = process.env.PHASE ?? 'before';
if (!URL_ || !SERVICE || !SITE) { console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SITE_URL'); process.exit(2); }
for (const u of [URL_, SITE]) {
  const h = new URL(u).hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(h)) { console.error(`Refusing to run against ${h}: tests only run on a local test backend.`); process.exit(2); }
}
const expoCalls = [];
const expo = createServer((req, res) => { req.resume().on('end', () => { expoCalls.push(req.url); res.setHeader('content-type', 'application/json'); res.end('{"data":[]}'); }); });
await new Promise((r) => expo.listen(PORT, '127.0.0.1', r));
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const results = [];
async function t(name, fn) {
  try { await fn(); results.push(true); console.log(`  ✓ ${name}`); }
  catch (e) { results.push(false); console.log(`  ✗ ${name}\n      ${String(e?.message ?? e).split('\n')[0]}`); }
}
console.log(`\nW2 order check, phase ${PHASE}: website with phone sending, database ${PHASE === 'before' ? 'without W2 yet' : 'after W2 rollback'}`);
await t('The database really has no phone table in this phase', async () => {
  const r = await admin.from('device_push_tokens').select('id').limit(1);
  assert.ok(r.error, 'device_push_tokens exists, so this phase is not what it claims');
});
let id;
await t('A real notification is answered normally (200, ok), nothing sent, Expo never called', async () => {
  const tag = Date.now().toString(36);
  const u = ok(await admin.auth.admin.createUser({ email: `w2.order.${PHASE}.${tag}@e2e.test`, password: 'Test-' + tag + '!9', email_confirm: true }), 'user').user;
  const city = ok(await admin.from('cities').select('id').eq('name', 'Denver').limit(1).single(), 'city').id;
  ok(await admin.from('profiles').insert({ id: u.id, first_name: 'Oda', birth_date: '1990-05-05', home_city_id: city, mode: 'date', terms_version: '2026-11-30' }), 'profile');
  id = ok(await admin.from('notifications').insert({ user_id: u.id, kind: 'approved' }).select('id').single(), 'notification').id;
  const r = await fetch(`${SITE}/api/push/dispatch`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
  const body = await r.json().catch(() => ({}));
  assert.equal(r.status, 200, JSON.stringify(body)); assert.equal(body.ok, true); assert.equal(body.sent, 0);
  assert.equal(expoCalls.length, 0, 'Expo was called');
});
await t('It is marked pushed, and a second call sends nothing more', async () => {
  const n = ok(await admin.from('notifications').select('pushed_at').eq('id', id).single(), 'read');
  assert.ok(n.pushed_at, 'pushed_at not set');
  const r = await fetch(`${SITE}/api/push/dispatch`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
  const body = await r.json().catch(() => ({}));
  assert.equal(r.status, 200); assert.equal(body.skipped, true, JSON.stringify(body));
});
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} W2 order checks passed (phase ${PHASE})`);
expo.close();
process.exit(passed === results.length ? 0 : 1);
