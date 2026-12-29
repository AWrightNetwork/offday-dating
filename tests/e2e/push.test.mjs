// Phone push notifications (A4) against the REAL private test backend: local Supabase from our migrations plus the
// website's own /api/push/dispatch. Expo's push service is replaced by a stand-in on this machine (EXPO_PUSH_URL,
// which the website only accepts for localhost), so nothing leaves the test machine and every push the server would
// send to a phone is captured and checked: who gets it, the words on the lock screen, the link it opens, and that
// each notification goes out once only. What only a real phone can prove (the banner itself, tapping it) stays on
// the physical-device plan.
//
// Run: SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… SITE_URL=http://localhost:3000 \
//      EXPO_STAND_IN_PORT=4555 node tests/e2e/push.test.mjs   (the website must run with EXPO_PUSH_URL=http://127.0.0.1:4555/send)
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SITE = process.env.SITE_URL, PORT = Number(process.env.EXPO_STAND_IN_PORT ?? 4555);
if (!URL_ || !ANON || !SERVICE || !SITE) { console.error('Set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and SITE_URL'); process.exit(2); }
for (const u of [URL_, SITE]) {
  const h = new URL(u).hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(h)) { console.error(`Refusing to run against ${h}: tests only run on a local test backend.`); process.exit(2); }
}

// ---- Expo stand-in: records each push; a token containing "Gone" answers DeviceNotRegistered in its ticket, like a
// deleted app. A token containing "Late" is accepted in its ticket and reported gone only in the delivery receipt,
// which is how Apple usually tells Expo about a deleted app.
const pushes = [], receiptAsks = [], lateTickets = new Set();
const expo = createServer((req, res) => {
  let s = '';
  req.on('data', (d) => { s += d; }).on('end', () => {
    res.setHeader('content-type', 'application/json');
    if (req.url?.endsWith('/getReceipts')) {
      const { ids = [] } = JSON.parse(s || '{}');
      receiptAsks.push(ids);
      res.end(JSON.stringify({ data: Object.fromEntries(ids.map((id) => [id, lateTickets.has(id)
        ? { status: 'error', message: 'not registered', details: { error: 'DeviceNotRegistered' } }
        : { status: 'ok' }])) }));
      return;
    }
    const msgs = JSON.parse(s || '[]');
    pushes.push(...msgs);
    res.end(JSON.stringify({ data: msgs.map((m) => {
      if (/Gone/.test(m.to)) return { status: 'error', message: 'not registered', details: { error: 'DeviceNotRegistered' } };
      const id = crypto.randomUUID();
      if (/Late/.test(m.to)) lateTickets.add(id);
      return { status: 'ok', id };
    }) }));
  });
});
await new Promise((r) => expo.listen(PORT, '127.0.0.1', r));

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);
const results = [];
async function t(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: String(e?.message ?? e).slice(0, 400) }); console.log(`  ✗ ${name}\n      ${String(e?.message ?? e).split('\n')[0]}`); }
}
const ok = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const pw = 'Test-' + Math.random().toString(36).slice(2) + '!9';
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
const tok = (s) => `ExponentPushToken[${s.padEnd(22, 'x')}]`;

async function member(email, allow = true) {
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) throw error;
  if (allow) ok(await admin.from('app_access').insert({ email, note: 'e2e push test' }), 'allowlist');
  const c = createClient(URL_, ANON, opts);
  ok(await c.auth.signInWithPassword({ email, password: pw }), 'sign in');
  return { id: data.user.id, email, c };
}
async function onboard(m, first, city) {
  ok(await m.c.from('profiles').insert({ id: m.id, first_name: first, birth_date: '1990-05-05', home_city_id: city, mode: 'date', terms_version: '2026-11-30' }), 'profile');
  const path = `${m.id}/${crypto.randomUUID()}.jpg`;
  ok(await m.c.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' }), 'photo');
  ok(await m.c.from('photos').insert({ user_id: m.id, storage_path: path, position: 0 }), 'photo row');
  ok(await m.c.rpc('submit_for_review'), 'submit');
}
// What the database trigger does in production: hand the website the new notification's id.
const dispatch = async (id) => {
  const r = await fetch(`${SITE}/api/push/dispatch`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const latest = async (userId, kind) => ok(await admin.from('notifications').select('id, kind, read_at').eq('user_id', userId).eq('kind', kind)
  .order('id', { ascending: false }).limit(1).single(), `latest ${kind}`).id;
const pushesTo = (token) => pushes.filter((p) => p.to === token);
// The database keeps one unread message notification per chat; opening the chat marks it read, so the next message
// makes a new one. This stands in for Bea opening the chat between messages.
const opensChat = async (m) => ok(await admin.from('notifications').update({ read_at: new Date().toISOString() })
  .eq('user_id', m.id).eq('kind', 'message').is('read_at', null), 'open chat');

(async () => {
  const city = async (name) => ok(await admin.from('cities').select('id').eq('name', name).limit(1).single(), name).id;
  const DEN = await city('Denver'), LA = await city('Los Angeles'), CHI = await city('Chicago');
  const tag = Date.now().toString(36);
  const ari = await member(`push.ari.${tag}@e2e.test`), bea = await member(`push.bea.${tag}@e2e.test`), boss = await member(`push.admin.${tag}@e2e.test`);
  const out = await member(`push.outsider.${tag}@e2e.test`, false);
  ok(await admin.from('admins').insert({ user_id: boss.id }), 'admin');
  await onboard(ari, 'Ari', LA); await onboard(bea, 'Bea', CHI); await onboard(boss, 'Boss', LA);
  for (const m of [ari, bea]) {
    ok(await m.c.from('stops').insert([{ user_id: m.id, stop_date: day(10), city_id: DEN, day_type: 'off' }]), 'stops');
    ok(await boss.c.rpc('admin_approve', { target: m.id, note: 'e2e push test' }), 'approve');
  }
  const BEA = tok(`bea${tag}`), ARI = tok(`ari${tag}`), BEA_GONE = tok(`beaGone${tag}`), BEA_LATE = tok(`beaLate${tag}`);
  let mid;

  console.log('\nPhone push notifications (A4), private backend, Expo replaced by a local stand-in');
  await t('Members register their phones; a waitlisted account and a malformed token are refused', async () => {
    ok(await bea.c.rpc('register_device_push', { push_token: BEA, device_platform: 'ios' }), 'bea registers');
    ok(await ari.c.rpc('register_device_push', { push_token: ARI, device_platform: 'android' }), 'ari registers');
    const r1 = await out.c.rpc('register_device_push', { push_token: tok(`out${tag}`), device_platform: 'ios' });
    assert.ok(r1.error && /private testing/.test(r1.error.message), `waitlisted: ${r1.error?.message ?? 'accepted'}`);
    const r2 = await bea.c.rpc('register_device_push', { push_token: 'https://collector.example/x', device_platform: 'ios' });
    assert.ok(r2.error, 'malformed token accepted');
    assert.equal(ok(await ari.c.from('device_push_tokens').select('token'), 'ari reads').length, 1, 'Ari sees only his own phone');
  });
  await t('Approval: “You’re in” goes to the approved member’s phone and opens Me', async () => {
    const p = pushesTo(BEA).length;
    const r = await dispatch(await latest(bea.id, 'approved'));
    assert.equal(r.status, 200); assert.equal(r.body.sent, 1, JSON.stringify(r.body));
    const m = pushesTo(BEA).slice(p)[0];
    assert.equal(m.title, 'You’re in'); assert.equal(m.data.url, '/me');
  });
  await t('A match reaches both phones, each naming the other person and opening the chat', async () => {
    ok(await ari.c.rpc('like_member', { target: bea.id }), 'like');
    mid = ok(await bea.c.rpc('like_member', { target: ari.id }), 'match');
    assert.ok(mid, 'matched');
    for (const [m, token, other] of [[bea, BEA, 'Ari'], [ari, ARI, 'Bea']]) {
      const before = pushesTo(token).length;
      const r = await dispatch(await latest(m.id, 'match'));
      assert.equal(r.body.sent, 1, JSON.stringify(r.body));
      const p = pushesTo(token).slice(before)[0];
      assert.equal(p.title, 'It’s a match'); assert.match(p.body, new RegExp(`You and ${other} liked each other`));
      assert.equal(p.data.url, `/matches/${mid}`); assert.equal(String(p.collapseId), String(mid));
    }
  });
  await t('A message goes only to the other person’s phone: sender’s name, never the message text', async () => {
    ok(await ari.c.from('messages').insert({ match_id: mid, body: 'Coffee near the venue at 2?' }), 'send');
    const a0 = pushesTo(ARI).length, b0 = pushesTo(BEA).length;
    const r = await dispatch(await latest(bea.id, 'message'));
    assert.equal(r.body.sent, 1, JSON.stringify(r.body));
    const p = pushesTo(BEA).slice(b0)[0];
    assert.equal(p.title, 'Ari'); assert.equal(p.body, 'Sent you a message');
    assert.ok(!JSON.stringify(p).includes('Coffee'), 'message text on the lock screen');
    assert.equal(p.sound, 'default'); assert.ok(p.badge >= 1, 'badge counts unread');
    assert.equal(pushesTo(ARI).length, a0, 'the sender’s own phone got nothing');
  });
  await t('Each notification is pushed once: a repeat and two at the same moment send nothing more', async () => {
    const id = await latest(bea.id, 'message');
    const b0 = pushesTo(BEA).length;
    const again = await dispatch(id);
    assert.equal(again.body.skipped, true);
    await opensChat(bea);
    ok(await ari.c.from('messages').insert({ match_id: mid, body: 'Or after soundcheck?' }), 'send 2');
    const id2 = await latest(bea.id, 'message');
    const both = await Promise.all([dispatch(id2), dispatch(id2)]);
    assert.equal(both.filter((x) => x.body.sent === 1).length, 1, JSON.stringify(both.map((x) => x.body)));
    assert.equal(pushesTo(BEA).length - b0, 1, 'one push for the second message, none for the repeat');
  });
  await t('Already read in the app: no push', async () => {
    await opensChat(bea);
    ok(await ari.c.from('messages').insert({ match_id: mid, body: 'See you then' }), 'send 3');
    const id = await latest(bea.id, 'message');
    ok(await admin.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id), 'read');
    const b0 = pushesTo(BEA).length;
    assert.equal((await dispatch(id)).body.skipped, true);
    assert.equal(pushesTo(BEA).length, b0);
  });
  await t('A plan names the sender and opens the chat; accepting tells the sender', async () => {
    const plan = ok(await ari.c.rpc('propose_plan', { target_match: mid, on_date: day(10), at_slot: 'afternoon', at_time: '14:00', what: 'coffee', at_place: 'Union Station café', plan_note: null }), 'propose');
    let b0 = pushesTo(BEA).length;
    await dispatch(await latest(bea.id, 'plan'));
    let p = pushesTo(BEA).slice(b0)[0];
    assert.equal(p?.title, 'Off-day plan'); assert.equal(p.body, 'Ari suggested an off-day plan'); assert.equal(p.data.url, `/matches/${mid}`);
    assert.ok(!JSON.stringify(p).includes('Union Station'), 'no place on the lock screen');
    ok(await bea.c.rpc('respond_plan', { target_plan: plan, new_status: 'accepted' }), 'accept');
    b0 = pushesTo(ARI).length;
    await dispatch(await latest(ari.id, 'plan'));
    p = pushesTo(ARI).slice(b0)[0];
    assert.equal(p?.body, 'Bea accepted your plan');
  });
  await t('Crossroads: only your own city and date on the lock screen, no names', async () => {
    ok(await admin.from('notifications').insert({ user_id: bea.id, kind: 'crossroad', about_date: day(10), about_city: DEN }), 'crossroad');
    const b0 = pushesTo(BEA).length;
    await dispatch(await latest(bea.id, 'crossroad'));
    const p = pushesTo(BEA).slice(b0)[0];
    assert.equal(p?.title, 'New crossroads'); assert.match(p.body, /Denver/); assert.match(p.body, /your off day/);
    assert.ok(!/Ari|Bea/.test(JSON.stringify(p)), 'a name on the lock screen');
    assert.equal(p.data.url, '/crossroads');
  });
  await t('Emergency pause: nothing buzzes a member’s phone while paused, nor afterwards; the admin alert still goes out', async () => {
    const BOSS = tok(`boss${tag}`);
    ok(await boss.c.rpc('register_device_push', { push_token: BOSS, device_platform: 'ios' }), 'admin phone');
    assert.equal(ok(await boss.c.rpc('admin_pause', { reason: 'e2e push pause', member_message: null }), 'pause'), true);
    const a0 = pushesTo(BOSS).length;
    const alert = await dispatch(await latest(boss.id, 'admin_alert'));
    assert.equal(alert.body.sent, 1, `admin alert sent: ${JSON.stringify(alert.body)}`);
    const pa = pushesTo(BOSS).slice(a0)[0];
    assert.equal(pa.title, 'Off Day security'); assert.equal(pa.body, 'Off Day was paused for every member.');
    ok(await admin.from('notifications').insert({ user_id: bea.id, kind: 'crossroad', about_date: day(10), about_city: DEN }), 'member notice during the pause');
    const held = await latest(bea.id, 'crossroad');
    const b0 = pushesTo(BEA).length;
    const r = await dispatch(held);
    assert.equal(r.status, 200); assert.equal(r.body.paused, true, JSON.stringify(r.body));
    assert.equal(pushesTo(BEA).length, b0, 'nothing pushed to Bea');
    assert.equal(ok(await boss.c.rpc('admin_resume', { note: 'e2e push pause over' }), 'resume'), true);
    const again = await dispatch(held);
    assert.equal(again.body.skipped, true, 'the held notice is never pushed later (no backlog)');
    assert.equal(pushesTo(BEA).length, b0, 'still nothing pushed to Bea');
    ok(await admin.from('notifications').insert({ user_id: bea.id, kind: 'crossroad', about_date: day(10), about_city: DEN }), 'after the pause');
    await dispatch(await latest(bea.id, 'crossroad'));
    assert.equal(pushesTo(BEA).length, b0 + 1, 'member pushes are back');
  });
  await t('A phone whose app was deleted is forgotten; the member’s other phone still gets pushes', async () => {
    ok(await bea.c.rpc('register_device_push', { push_token: BEA_GONE, device_platform: 'ios' }), 'second phone');
    await opensChat(bea);
    ok(await ari.c.from('messages').insert({ match_id: mid, body: 'One more' }), 'send 4');
    const r = await dispatch(await latest(bea.id, 'message'));
    assert.equal(r.body.sent, 1, JSON.stringify(r.body));
    const left = ok(await admin.from('device_push_tokens').select('token').eq('user_id', bea.id), 'tokens').map((x) => x.token);
    assert.deepEqual(left, [BEA]);
  });
  await t('A deleted app reported only in Expo’s delivery receipt is forgotten a few seconds later; the working phone stays', async () => {
    ok(await bea.c.rpc('register_device_push', { push_token: BEA_LATE, device_platform: 'ios' }), 'old phone');
    await opensChat(bea);
    const asks0 = receiptAsks.length;
    ok(await ari.c.from('messages').insert({ match_id: mid, body: 'Last one' }), 'send 5');
    const r = await dispatch(await latest(bea.id, 'message'));
    assert.equal(r.body.sent, 2, `both tickets were accepted: ${JSON.stringify(r.body)}`);
    let left = [];
    for (let i = 0; i < 30; i++) {   // the website waits about 4 s after answering, then reads the receipts
      left = ok(await admin.from('device_push_tokens').select('token').eq('user_id', bea.id), 'tokens').map((x) => x.token);
      if (!left.includes(BEA_LATE)) break;
      await new Promise((res) => setTimeout(res, 500));
    }
    assert.deepEqual(left, [BEA], 'the phone reported gone in its receipt is forgotten, the other is kept');
    assert.ok(receiptAsks.slice(asks0).some((ids) => ids.length === 2), 'receipts were read for both accepted tickets');
  });
  await t('Bad or unknown ids are refused or skipped; nothing is sent', async () => {
    const n0 = pushes.length;
    assert.equal((await dispatch('1; drop table')).status, 400);
    assert.equal((await dispatch(2_000_000_000)).body.skipped, true);
    assert.equal(pushes.length, n0);
  });
  await t('A phone that signs in to another account stops getting the first account’s pushes', async () => {
    ok(await ari.c.rpc('register_device_push', { push_token: BEA, device_platform: 'ios' }), 'ari on Bea’s phone');
    const owners = ok(await admin.from('device_push_tokens').select('user_id').eq('token', BEA), 'owner').map((x) => x.user_id);
    assert.deepEqual(owners, [ari.id]);
    ok(await bea.c.rpc('register_device_push', { push_token: BEA, device_platform: 'ios' }), 'back to Bea');
  });
  await t('Deleting the account forgets every phone', async () => {
    ok(await admin.auth.admin.deleteUser(bea.id), 'delete');
    assert.equal(ok(await admin.from('device_push_tokens').select('id').eq('token', BEA), 'gone').length, 0);
  });

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} push checks passed (${pushes.length} pushes captured by the stand-in, ${receiptAsks.length} receipt reads)`);
  writeFileSync('push-results.json', JSON.stringify({ at: new Date().toISOString(), passed, total: results.length, results, pushes }, null, 2));
  expo.close();
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error('Push run crashed:', e); writeFileSync('push-results.json', JSON.stringify({ crashed: String(e?.stack ?? e) })); process.exit(1); });
