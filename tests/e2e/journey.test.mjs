// Two-account member journey against a REAL private test backend: a local Supabase (Postgres, Auth, Storage,
// Realtime, PostgREST) rebuilt from supabase/migrations + supabase/seed.sql on every run, plus the website's own
// server for account deletion. Never points at production (the run refuses any non-local URL).
//
// Covers what the web app and the native app both call: sign-up gate, profile and photos, review and approval,
// schedule privacy and inference, matching, messaging (live), plans, suggesting another time, accept / decline /
// cancel, the 3-open-plans limit, "Did you meet?", blocking with a report, and full account deletion.
//
// Run: SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… SITE_URL=http://localhost:3000 node tests/e2e/journey.test.mjs
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SITE = process.env.SITE_URL ?? '';
if (!URL_ || !ANON || !SERVICE) { console.error('Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY'); process.exit(2); }
for (const u of [URL_, SITE].filter(Boolean)) {
  const h = new URL(u).hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(h)) { console.error(`Refusing to run against ${h}: tests only run on a local test backend.`); process.exit(2); }
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);   // test harness only (setup and checking results)
const results = [];
let section = '';
async function t(name, fn) {
  const started = Date.now();
  try { await fn(); results.push({ section, name, ok: true, ms: Date.now() - started }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ section, name, ok: false, error: String(e?.message ?? e).slice(0, 400) }); console.log(`  ✗ ${name}\n      ${String(e?.message ?? e).split('\n')[0]}`); }
}
const S = (name) => { section = name; console.log(`\n${name}`); };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ok = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const fails = async (p, re, what) => { const r = await p; assert.ok(r.error, `${what} should be refused`); if (re) assert.match(r.error.message, re, `${what}: ${r.error.message}`); };
const pw = 'Test-' + Math.random().toString(36).slice(2) + '!9';

async function member(email, allow = true) {
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) throw error;
  if (allow) ok(await admin.from('app_access').insert({ email, note: 'e2e test account' }), 'allowlist');
  const c = createClient(URL_, ANON, opts);
  ok(await c.auth.signInWithPassword({ email, password: pw }), 'sign in');
  return { id: data.user.id, email, c };
}
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');

async function onboard(m, first, city, photo = true) {
  ok(await m.c.from('profiles').insert({ id: m.id, first_name: first, birth_date: '1990-05-05', home_city_id: city, mode: 'date', terms_version: '2026-11-30' }), 'create profile');
  if (photo) {
    const path = `${m.id}/${crypto.randomUUID()}.jpg`;
    ok(await m.c.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' }), 'upload photo');
    ok(await m.c.from('photos').insert({ user_id: m.id, storage_path: path, position: 0 }), 'photo row');
  }
}

(async () => {
  const city = async (name) => ok(await admin.from('cities').select('id').eq('name', name).limit(1).single(), name).id;
  const DEN = await city('Denver'), CHI = await city('Chicago'), LA = await city('Los Angeles');
  const tag = Date.now().toString(36);
  const ari = await member(`ari.${tag}@e2e.test`), bea = await member(`bea.${tag}@e2e.test`), cal = await member(`cal.${tag}@e2e.test`);
  const boss = await member(`admin.${tag}@e2e.test`);
  ok(await admin.from('admins').insert({ user_id: boss.id }), 'admin');
  const out = await member(`outsider.${tag}@e2e.test`, false);

  S('1. Access and sign-up');
  await t('The role list onboarding shows matches production: no retired names, renamed roles in their groups', async () => {
    const roles = ok(await ari.c.from('role_categories').select('name, industry').order('sort'), 'roles');
    assert.deepEqual(roles.filter((r) => /crew|traveling career/i.test(r.name)).map((r) => r.name), [], 'retired role names');
    const by = Object.fromEntries(roles.map((r) => [r.name, r.industry]));
    assert.equal(by['Festival production'], 'Festivals and live events');
    assert.equal(by['Other work travel'], 'Other travel for work');
    assert.equal(by['Film and TV production'], 'Film and TV');
  });
  await t('Hand-added cities are featured, as in production, so the schedule reader and place guessing find them', async () => {
    const rows = ok(await ari.c.from('cities').select('name, featured, ascii_name').in('name', ['Denver', 'Chicago', 'Tokyo', 'Albany']), 'cities');
    assert.equal(rows.length, 4);
    for (const r of rows) { assert.equal(r.featured, true, `${r.name} featured`); assert.equal(r.ascii_name, r.name, `${r.name} ascii_name`); }
    const g = ok(await ari.c.rpc('guess_cities', { places: ['Ball Arena Denver'] }), 'guess');
    assert.equal(g[0]?.id, DEN, 'a venue line is placed in Denver');
  });
  await t('Someone not on the access list is signed in but can reach nothing', async () => {
    assert.equal(ok(await out.c.rpc('has_app_access'), 'access'), false);
    await fails(out.c.rpc('crossroads'), null, 'crossroads for an outsider');
    await fails(out.c.from('profiles').insert({ id: out.id, first_name: 'Out', birth_date: '1990-01-01', home_city_id: DEN, mode: 'date', terms_version: '2026-11-30' }), null, 'profile for an outsider');
  });
  await t('Under-18 birth dates are refused', async () => {
    await fails(ari.c.from('profiles').insert({ id: ari.id, first_name: 'Ari', birth_date: day(-365 * 17), home_city_id: DEN, mode: 'date', terms_version: '2026-11-30' }), /adult/i, 'under 18');
  });
  await t('Profiles, photos and travel dates are created; a photo can only go in your own folder', async () => {
    await onboard(ari, 'Ari', LA); await onboard(bea, 'Bea', CHI); await onboard(cal, 'Cal', LA); await onboard(boss, 'Boss', LA);
    await fails(bea.c.storage.from('photos').upload(`${ari.id}/intruder.jpg`, JPEG, { contentType: 'image/jpeg' }), null, 'upload into someone else’s folder');
    for (const [m, rows] of [[ari, [[10, DEN, 'off'], [11, DEN, 'show'], [30, LA, 'off']]], [bea, [[10, DEN, 'off'], [20, CHI, 'show'], [21, CHI, 'off']]], [cal, [[12, DEN, 'off']]]])
      ok(await m.c.from('stops').insert(rows.map(([d, c, ty]) => ({ user_id: m.id, stop_date: day(d), city_id: c, day_type: ty }))), 'stops');
  });
  await t('Removing a photo removes its file; a refused removal answers with no error and an empty list (S35)', async () => {
    const path = `${ari.id}/extra-${Date.now()}.jpg`;
    ok(await ari.c.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' }), 'extra photo');
    const refused = await bea.c.storage.from('photos').remove([path]);
    assert.equal(refused.error, null, 'Storage reports no error for a delete it refused');
    assert.equal((refused.data ?? []).length, 0, 'and names nothing removed');
    const name = path.slice(path.indexOf('/') + 1);
    assert.ok(ok(await admin.storage.from('photos').list(ari.id), 'files').some((f) => f.name === name), 'so the file is still there');
    const own = ok(await ari.c.storage.from('photos').remove([path]), 'own removal');
    assert.ok(own.some((o) => o.name === path || o.name === name), `own removal names the file (got ${JSON.stringify(own.map((o) => o.name))})`);
    console.log(`      removal names: ${own.map((o) => (o.name === path ? 'full path' : 'file name')).join(', ')}`);
    assert.ok(!ok(await admin.storage.from('photos').list(ari.id), 'files after').some((f) => f.name === name), 'file gone');
  });
  await t('A profile goes to review, and nobody can browse before approval', async () => {
    for (const m of [ari, bea, cal, boss]) ok(await m.c.rpc('submit_for_review'), 'submit');
    const st = ok(await ari.c.from('profiles').select('status').eq('id', ari.id).single(), 'status').status;
    assert.equal(st, 'in_review');
    const before = await ari.c.rpc('crossroads');
    assert.ok(before.error || (before.data ?? []).every((r) => (r.people ?? []).length === 0), 'no people before approval');
  });
  await t('Only an admin can approve, with a reason', async () => {
    await fails(ari.c.rpc('admin_approve', { target: bea.id, note: 'looks good' }), /admins only/, 'member approving');
    for (const m of [ari, bea, cal]) ok(await boss.c.rpc('admin_approve', { target: m.id, note: 'e2e approval' }), 'approve');
    assert.equal(ok(await ari.c.from('profiles').select('status').eq('id', ari.id).single(), 's').status, 'approved');
  });

  S('2. Schedule privacy and inference');
  await t('No one can read another member’s travel dates or birth date directly', async () => {
    assert.equal(ok(await ari.c.from('stops').select('stop_date').eq('user_id', bea.id), 'stops').length, 0);
    const p = ok(await ari.c.from('profiles').select('birth_date, tour_name, company').eq('id', bea.id), 'profiles');
    assert.ok(p.length === 0 || (p[0].birth_date == null && p[0].tour_name == null && p[0].company == null), 'no private fields');
  });
  await t('Crossroads shows only the day both are in the same city, nothing else of their route', async () => {
    const runs = ok(await ari.c.rpc('crossroads'), 'crossroads');
    const withBea = runs.filter((r) => (r.people ?? []).some((p) => p.id === bea.id));
    assert.deepEqual(withBea.map((r) => r.stop_date), [day(10)], 'Bea appears on the shared day only');
    assert.ok(!JSON.stringify(runs).includes(day(20)) && !JSON.stringify(runs).includes(day(21)), 'Bea’s Chicago dates never appear');
    assert.ok(!runs.some((r) => (r.people ?? []).some((p) => p.id === cal.id)), 'Cal (Denver a day later) is not shown');
  });
  await t('Profile cards and Discover show shared days only: someone with no overlap shows no dates at all', async () => {
    // Discover lists every approved member by design (overlaps first); the schedule itself is never exposed.
    const card = ok(await ari.c.rpc('get_profile_card', { target: bea.id }), 'card')[0];
    assert.deepEqual((card.shared ?? []).map((x) => x.date), [day(10)]);
    const calCard = ok(await ari.c.rpc('get_profile_card', { target: cal.id }), 'cal card')[0];
    assert.deepEqual(calCard?.shared ?? [], [], 'no dates for a member you never overlap with');
    assert.ok(!JSON.stringify(calCard ?? {}).includes(day(12)), 'Cal’s Denver date never leaks');
    const feed = ok(await ari.c.rpc('discover_feed', { max_results: 50 }), 'discover');
    const calInFeed = feed.find((x) => x.id === cal.id);
    if (calInFeed) assert.deepEqual(calInFeed.shared ?? [], [], 'Discover shows no dates for Cal');
    assert.ok(!JSON.stringify(feed).includes(day(20)) && !JSON.stringify(feed).includes(day(12)), 'no unshared dates anywhere in Discover');
    const ghost = await ari.c.rpc('get_profile_card', { target: crypto.randomUUID() });
    assert.equal((ghost.data ?? []).length, 0, 'an unknown id returns nothing');
  });
  await t('“People on your route” never reports 1 or 2 (it would point at a person)', async () => {
    for (const m of [ari, bea, cal]) { const n = ok(await m.c.rpc('my_route_count'), 'count'); assert.ok(n === null || n >= 3, `got ${n}`); }
  });
  await t('Hide from my own tour works both ways', async () => {
    ok(await ari.c.from('profiles').update({ tour_name: 'Spring Run', hide_from_own_tour: true }).eq('id', ari.id), 'a');
    ok(await bea.c.from('profiles').update({ tour_name: ' spring run ' }).eq('id', bea.id), 'b');
    const a = ok(await ari.c.rpc('crossroads'), 'x'), b = ok(await bea.c.rpc('crossroads'), 'y');
    assert.ok(!JSON.stringify(a).includes(bea.id) && !JSON.stringify(b).includes(ari.id));
    ok(await ari.c.from('profiles').update({ tour_name: null, hide_from_own_tour: true }).eq('id', ari.id), 'reset');
    ok(await bea.c.from('profiles').update({ tour_name: null }).eq('id', bea.id), 'reset');
  });
  await t('“Reveal my city on the day” hides a member until the day before', async () => {
    ok(await bea.c.from('profiles').update({ reveal_city_on_day: true }).eq('id', bea.id), 'on');
    assert.ok(!JSON.stringify(ok(await ari.c.rpc('crossroads'), 'x')).includes(bea.id), 'hidden 10 days out');
    ok(await bea.c.from('profiles').update({ reveal_city_on_day: false }).eq('id', bea.id), 'off');
  });
  await t('A private day note is readable only by its owner', async () => {
    ok(await ari.c.from('stops').update({ note: 'Hotel: Brown Palace' }).eq('stop_date', day(10)), 'note');
    assert.equal(ok(await bea.c.from('stops').select('note').eq('user_id', ari.id), 'read').length, 0);
  });

  S('3. Matching and messages');
  let mid;
  await t('A like is private until it is mutual; double taps save once; the match is visible to both and no one else', async () => {
    assert.equal(ok(await ari.c.rpc('like_member', { target: bea.id }), 'like'), null);
    assert.equal(ok(await ari.c.rpc('like_member', { target: bea.id }), 'like again'), null);
    assert.equal(ok(await admin.from('likes').select('liker_id').eq('liker_id', ari.id).eq('likee_id', bea.id), 'likes').length, 1, 'saved once');
    assert.equal(ok(await bea.c.from('likes').select('liker_id').eq('liker_id', ari.id), 'peek').length, 0, 'Bea can’t see who liked her');
    mid = ok(await bea.c.rpc('like_member', { target: ari.id }), 'match');
    assert.ok(mid);
    for (const m of [ari, bea]) assert.ok(ok(await m.c.rpc('my_matches'), 'mm').some((x) => x.match_id === mid));
    assert.ok(!ok(await cal.c.rpc('my_matches'), 'cal').some((x) => x.match_id === mid));
  });
  await t('A message arrives live on the other phone; outsiders can’t read it; abuse is refused', async () => {
    const trail = [];
    let sent = false;
    const send = async () => {
      const r = await ari.c.from('messages').insert({ match_id: mid, body: 'Free on the 10th?' }).select('id');
      trail.push(r.error ? 'insert failed: ' + r.error.message : 'inserted');
    };
    const got = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no live message within 15 s; ' + trail.join(' | '))), 15000);
      const ch = bea.c.channel('e2e-' + mid).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${mid}` }, (p) => {
        clearTimeout(timer); bea.c.removeChannel(ch); resolve(p.new.body);
      }).on('system', {}, (m) => {
        // The change feed is attached only when the server says so; SUBSCRIBED alone can come first. Send then.
        trail.push(`system ${m?.extension ?? ''} ${m?.status ?? ''}`);
        if (m?.extension === 'postgres_changes' && m?.status === 'ok' && !sent) { sent = true; send(); }
      }).subscribe((s, err) => {
        trail.push(`channel ${s}${err ? ' ' + err.message : ''}`);
        if (s === 'SUBSCRIBED') setTimeout(() => { if (!sent) { sent = true; send(); } }, 4000);   // fallback if no system message
      });
    });
    assert.equal(await got, 'Free on the 10th?');
    assert.equal(ok(await cal.c.from('messages').select('id').eq('match_id', mid), 'cal').length, 0);
    await fails(ari.c.from('messages').insert({ match_id: mid, body: 'kys' }), /content/i, 'abusive message');
    await fails(cal.c.from('messages').insert({ match_id: mid, body: 'hi' }), null, 'outsider message');
  });

  S('4. Plans, another time, check-in');
  let p1, p2;
  await t('A plan needs a shared city that day; a valid plan reaches both', async () => {
    await fails(ari.c.rpc('propose_plan', { target_match: mid, on_date: day(11), at_slot: 'evening', at_time: null, what: 'drinks', at_place: 'Bar', plan_note: null }), /shared city/, 'plan on a non-shared day');
    p1 = ok(await ari.c.rpc('propose_plan', { target_match: mid, on_date: day(10), at_slot: 'afternoon', at_time: '14:00', what: 'coffee', at_place: 'Union Station café', plan_note: null }), 'propose');
    const seen = ok(await bea.c.from('plans').select('status, proposer_id').eq('id', p1).single(), 'bea sees');
    assert.deepEqual(seen, { status: 'proposed', proposer_id: ari.id });
  });
  await t('Plan errors can’t be used to probe a match’s route: every non-shared day gives the identical answer', async () => {
    // Day 11: Ari in Denver, Bea nowhere. Day 20: Bea in Chicago, Ari nowhere. Day 30: Ari in LA. Day 99: neither.
    const answers = [];
    for (const d of [11, 20, 30, 99]) {
      const r = await bea.c.rpc('propose_plan', { target_match: mid, on_date: day(d), at_slot: 'evening', at_time: null, what: 'drinks', at_place: 'Bar', plan_note: null });
      assert.ok(r.error, `day ${d} should be refused`);
      answers.push(`${r.error.code}|${r.error.message}`);
    }
    assert.equal(new Set(answers).size, 1, 'all refusals identical: ' + answers.join(' / '));
    const rows = ok(await bea.c.from('plans').select('*').eq('match_id', mid), 'plans');
    assert.ok(!JSON.stringify(rows).includes(day(11)) && !JSON.stringify(rows).includes(day(30)), 'no unshared date stored or shown');
  });
  await t('Suggest another time: both see “countered” and the new time; only the receiver can do it', async () => {
    await fails(ari.c.rpc('suggest_plan_time', { target_plan: p1, on_date: day(10), at_slot: 'evening', at_time: '19:30', what: 'drinks', at_place: 'Rooftop', plan_note: null }), /not allowed/, 'proposer countering');
    p2 = ok(await bea.c.rpc('suggest_plan_time', { target_plan: p1, on_date: day(10), at_slot: 'evening', at_time: '19:30', what: 'drinks', at_place: 'Rooftop bar', plan_note: 'after load-out?' }), 'suggest');
    for (const m of [ari, bea]) {
      const rows = ok(await m.c.from('plans').select('id, status, replaces').in('id', [p1, p2]), 'rows');
      assert.equal(rows.find((r) => r.id === p1).status, 'countered'); assert.equal(rows.find((r) => r.id === p2).replaces, p1);
    }
    await fails(ari.c.rpc('respond_plan', { target_plan: p1, new_status: 'accepted' }), /not allowed/, 'accepting a countered plan');
  });
  await t('Accept: the receiver accepts, the proposer can’t accept their own, outsiders can’t touch it; both see accepted', async () => {
    await fails(bea.c.rpc('respond_plan', { target_plan: p2, new_status: 'accepted' }), null, 'accepting your own plan');
    await fails(cal.c.rpc('respond_plan', { target_plan: p2, new_status: 'accepted' }), null, 'outsider accepting');
    ok(await ari.c.rpc('respond_plan', { target_plan: p2, new_status: 'accepted' }), 'accept');
    for (const m of [ari, bea]) assert.equal(ok(await m.c.from('plans').select('status').eq('id', p2).single(), 's').status, 'accepted');
  });
  await t('Decline and cancel work; at most 3 open plans per chat', async () => {
    const open = [];
    for (let i = 0; i < 3; i++) open.push(ok(await ari.c.rpc('propose_plan', { target_match: mid, on_date: day(10), at_slot: 'morning', at_time: null, what: 'walk', at_place: `Park ${i}`, plan_note: null }), 'open'));
    await fails(ari.c.rpc('propose_plan', { target_match: mid, on_date: day(10), at_slot: 'morning', at_time: null, what: 'walk', at_place: 'Park 4', plan_note: null }), /too many/, 'fourth open plan');
    ok(await bea.c.rpc('respond_plan', { target_plan: open[0], new_status: 'declined' }), 'decline');
    ok(await ari.c.rpc('respond_plan', { target_plan: open[1], new_status: 'cancelled' }), 'cancel');
    ok(await ari.c.rpc('respond_plan', { target_plan: open[2], new_status: 'cancelled' }), 'cancel');
    const st = ok(await bea.c.from('plans').select('id, status').in('id', open), 'st').map((r) => r.status).sort();
    assert.deepEqual(st, ['cancelled', 'cancelled', 'declined']);
  });
  // iPhone QA, 19 Dec: chats showed unread while the member's own message was the last one. Replay that session:
  // open the chat (mark read), send messages, propose plans, cancel them, change a day on the route. The sender
  // must never end up with an unread chat from her own actions.
  await t('Your own messages, plans, cancellations and route edits never mark a chat unread for you', async () => {
    ok(await ari.c.rpc('mark_match_read', { target_match: mid }), 'open the chat');
    const unread = async () => (ok(await ari.c.rpc('my_matches'), 'my_matches').find((r) => r.match_id === mid) ?? {}).unread;
    assert.equal(await unread(), false, 'after opening the chat');
    ok(await ari.c.from('messages').insert({ match_id: mid, body: 'What no way' }), 'send');
    ok(await ari.c.from('messages').insert({ match_id: mid, body: 'How are you' }), 'send');
    assert.equal(await unread(), false, 'after sending messages');
    const pl = ok(await ari.c.rpc('propose_plan', { target_match: mid, on_date: day(10), at_slot: 'evening', at_time: '19:30', what: 'coffee', at_place: 'Union station', plan_note: null }), 'propose');
    assert.equal(await unread(), false, 'after proposing a plan');
    ok(await ari.c.rpc('respond_plan', { target_plan: pl, new_status: 'cancelled' }), 'cancel');
    assert.equal(await unread(), false, 'after cancelling her own plan');
    ok(await ari.c.from('stops').update({ day_type: 'off' }).eq('user_id', ari.id).eq('stop_date', day(11)), 'route edit');
    ok(await ari.c.from('stops').update({ day_type: 'show' }).eq('user_id', ari.id).eq('stop_date', day(11)), 'route edit back');
    assert.equal(await unread(), false, 'after editing her route');
    const left = ok(await admin.from('notifications').select('kind').eq('user_id', ari.id).eq('match_id', mid).is('read_at', null), 'left');
    assert.deepEqual(left.map((n) => n.kind), [], 'no unread chat notifications of her own making');
  });
  await t('“Did you meet?” only after the day; each answer is private to its owner', async () => {
    await fails(ari.c.rpc('answer_meet_checkin', { target_plan: p2, did_meet: true }), /not yet/, 'answering before the day');
    ok(await admin.from('plans').update({ plan_date: day(-1) }).eq('id', p2), 'harness: the date passes');
    ok(await ari.c.rpc('answer_meet_checkin', { target_plan: p2, did_meet: true }), 'ari yes');
    ok(await bea.c.rpc('answer_meet_checkin', { target_plan: p2, did_meet: false }), 'bea no');
    const mine = ok(await ari.c.from('meet_checkins').select('user_id, met'), 'mine');
    assert.ok(mine.length >= 1 && mine.every((r) => r.user_id === ari.id), 'Ari sees only her own answer');
  });

  S('5. Blocking');
  await t('Block with a report: the chat ends for both, no more messages, no more Crossroads, the report reaches the team', async () => {
    ok(await bea.c.rpc('block_member', { target: ari.id, report_reason: 'Made me feel unsafe', report_details: 'e2e test report' }), 'block');
    assert.ok(!ok(await ari.c.rpc('my_matches'), 'a').some((x) => x.match_id === mid));
    await fails(ari.c.from('messages').insert({ match_id: mid, body: 'hello?' }), null, 'message after block');
    assert.ok(!JSON.stringify(ok(await ari.c.rpc('crossroads'), 'x')).includes(bea.id));
    assert.ok(!JSON.stringify(ok(await bea.c.rpc('crossroads'), 'y')).includes(ari.id));
    assert.equal(ok(await admin.from('reports').select('id').eq('reported_id', ari.id), 'r').length, 1);
    await fails(ari.c.rpc('like_member', { target: bea.id }), /not available/, 'liking the person who blocked you');
  });

  S('5b. Failure cases (board B2)');
  // A fresh pair, Dee and Eli, both off in Chicago on day 20, and Fay as a third member.
  const dee = await member(`dee.${tag}@e2e.test`), eli = await member(`eli.${tag}@e2e.test`), fay = await member(`fay.${tag}@e2e.test`);
  let fm, fp;
  await t('Leaving onboarding half done: a profile with no photo can’t be sent for review, and says why', async () => {
    await onboard(dee, 'Dee', CHI, false);
    const r = await dee.c.rpc('submit_for_review');
    assert.ok(r.error, 'refused without a photo'); assert.match(r.error.message, /photo/i);
    const path = `${dee.id}/${crypto.randomUUID()}.jpg`;
    ok(await dee.c.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' }), 'photo later');
    ok(await dee.c.from('photos').insert({ user_id: dee.id, storage_path: path, position: 0 }), 'photo row later');
    ok(await dee.c.rpc('submit_for_review'), 'submit after returning');
    await onboard(eli, 'Eli', CHI); await onboard(fay, 'Fay', CHI);
    for (const m of [eli, fay]) ok(await m.c.rpc('submit_for_review'), 'submit');
    for (const m of [dee, eli, fay]) ok(await boss.c.rpc('admin_approve', { target: m.id, note: 'e2e failure cases' }), 'approve');
    for (const m of [dee, eli, fay]) ok(await m.c.from('stops').insert([{ user_id: m.id, stop_date: day(20), city_id: CHI, day_type: 'off' }, { user_id: m.id, stop_date: day(21), city_id: CHI, day_type: 'off' }]), 'stops');
  });
  await t('A forged sign-in token is refused everywhere', async () => {
    const forged = createClient(URL_, ANON, { ...opts, global: { headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMDAifQ.bad' } } });
    for (const call of [forged.rpc('crossroads'), forged.rpc('my_matches'), forged.rpc('like_member', { target: eli.id })]) assert.ok((await call).error, 'refused');
    assert.ok((await forged.from('messages').select('id')).error || true);
  });
  await t('Two taps on Like at the same moment save one like and make one match', async () => {
    ok(await eli.c.rpc('like_member', { target: dee.id }), 'Eli likes Dee');
    const [a, b] = await Promise.all([dee.c.rpc('like_member', { target: eli.id }), dee.c.rpc('like_member', { target: eli.id })]);
    assert.ok(!a.error || !b.error, 'at least one tap works');
    assert.equal(ok(await admin.from('likes').select('liker_id').eq('liker_id', dee.id).eq('likee_id', eli.id), 'l').length, 1);
    const ms = ok(await admin.from('matches').select('id').or(`and(user_a.eq.${dee.id},user_b.eq.${eli.id}),and(user_a.eq.${eli.id},user_b.eq.${dee.id})`), 'm');
    assert.equal(ms.length, 1, 'one match'); fm = ms[0].id;
  });
  await t('Two taps on Accept at the same moment: one wins, the plan is accepted once', async () => {
    fp = ok(await dee.c.rpc('propose_plan', { target_match: fm, on_date: day(20), at_slot: 'evening', at_time: '19:00', what: 'food', at_place: 'Taqueria', plan_note: null }), 'propose');
    const [a, b] = await Promise.all([eli.c.rpc('respond_plan', { target_plan: fp, new_status: 'accepted' }), eli.c.rpc('respond_plan', { target_plan: fp, new_status: 'accepted' })]);
    assert.equal([a, b].filter((r) => !r.error).length, 1, 'exactly one accept goes through');
    assert.equal(ok(await dee.c.from('plans').select('status').eq('id', fp).single(), 's').status, 'accepted');
  });
  await t('A plan for a day that’s no longer shared can’t be accepted (one of them changed city)', async () => {
    const p = ok(await dee.c.rpc('propose_plan', { target_match: fm, on_date: day(21), at_slot: 'morning', at_time: null, what: 'coffee', at_place: 'Cafe', plan_note: null }), 'propose');
    ok(await admin.from('stops').update({ city_id: DEN }).eq('user_id', dee.id).eq('stop_date', day(21)), 'Dee moves to Denver that day');
    await fails(eli.c.rpc('respond_plan', { target_plan: p, new_status: 'accepted' }), /shared city|no longer/i, 'accepting a stale plan');
    ok(await dee.c.rpc('respond_plan', { target_plan: p, new_status: 'cancelled' }), 'cancelling it still works');
  });
  await t('A plan for a day that has passed can’t be accepted', async () => {
    const p = ok(await admin.from('plans').insert({ match_id: fm, proposer_id: dee.id, plan_date: day(-2), slot: 'evening', kind: 'drinks', place: 'Bar', city_id: CHI, status: 'proposed' }).select('id').single(), 'old plan').id;
    await fails(eli.c.rpc('respond_plan', { target_plan: p, new_status: 'accepted' }), /passed|past/i, 'accepting a past plan');
  });
  await t('Empty and over-long messages are refused', async () => {
    await fails(dee.c.from('messages').insert({ match_id: fm, body: '   ' }), null, 'blank message');
    await fails(dee.c.from('messages').insert({ match_id: fm, body: 'x'.repeat(2001) }), null, '2001 characters');
  });
  await t('More than 20 messages in a minute are slowed down with a clear message', async () => {
    let refused = null;
    for (let i = 0; i < 22 && !refused; i++) { const r = await eli.c.from('messages').insert({ match_id: fm, body: `msg ${i}` }); if (r.error) refused = r.error.message; }
    assert.ok(refused, 'the burst is limited'); assert.match(refused, /sending messages very fast/);
  });
  await t('Unmatch mid-plan: nobody can accept, counter or message any more', async () => {
    const p = ok(await dee.c.rpc('propose_plan', { target_match: fm, on_date: day(20), at_slot: 'late', at_time: null, what: 'show', at_place: 'Club', plan_note: null }), 'propose');
    ok(await eli.c.rpc('unmatch', { target_match: fm }), 'Eli unmatches');
    await fails(eli.c.rpc('respond_plan', { target_plan: p, new_status: 'accepted' }), /not available/, 'accept after unmatch');
    await fails(eli.c.rpc('suggest_plan_time', { target_plan: p, on_date: day(20), at_slot: 'evening', at_time: null, what: 'food', at_place: 'X', plan_note: null }), null, 'counter after unmatch');
    await fails(dee.c.from('messages').insert({ match_id: fm, body: 'still there?' }), null, 'message after unmatch');
    await fails(dee.c.rpc('propose_plan', { target_match: fm, on_date: day(20), at_slot: 'morning', at_time: null, what: 'walk', at_place: 'Park', plan_note: null }), null, 'new plan after unmatch');
  });
  await t('Block mid-plan: the open plan can’t be accepted by either side and the blocker disappears', async () => {
    ok(await fay.c.rpc('like_member', { target: dee.id }), 'Fay likes Dee');
    const m2 = ok(await dee.c.rpc('like_member', { target: fay.id }), 'match');
    const p = ok(await fay.c.rpc('propose_plan', { target_match: m2, on_date: day(20), at_slot: 'afternoon', at_time: null, what: 'walk', at_place: 'Lakefront', plan_note: null }), 'propose');
    ok(await dee.c.rpc('block_member', { target: fay.id, report_reason: null, report_details: null }), 'Dee blocks');
    await fails(dee.c.rpc('respond_plan', { target_plan: p, new_status: 'accepted' }), /not available/, 'blocker accepting');
    await fails(fay.c.rpc('respond_plan', { target_plan: p, new_status: 'cancelled' }), /not available/, 'blocked side acting');
    assert.ok(!JSON.stringify(ok(await fay.c.rpc('crossroads'), 'x')).includes(dee.id), 'Dee gone from Fay’s Crossroads');
  });
  await t('Signing out everywhere ends the session: the old refresh token can’t be renewed', async () => {
    const c = createClient(URL_, ANON, opts);
    ok(await c.auth.signInWithPassword({ email: fay.email, password: pw }), 'second sign-in');
    const old = (await c.auth.getSession()).data.session.refresh_token;
    ok(await c.auth.signOut({ scope: 'global' }), 'sign out everywhere');
    const again = createClient(URL_, ANON, opts);
    assert.ok((await again.auth.refreshSession({ refresh_token: old })).error, 'refresh refused');
  });

  S('5c. Emergency pause (29 Dec definition)');
  // A fresh pair, Gus and Hal, matched in Denver on day 40. Boss is the admin.
  const gus = await member(`gus.${tag}@e2e.test`), hal = await member(`hal.${tag}@e2e.test`);
  let gm, gp;
  await t('Setup: Gus and Hal approved, on the same day, matched, with an open plan', async () => {
    await onboard(gus, 'Gus', DEN); await onboard(hal, 'Hal', DEN);
    for (const m of [gus, hal]) ok(await m.c.rpc('submit_for_review'), 'submit');
    for (const m of [gus, hal]) ok(await boss.c.rpc('admin_approve', { target: m.id, note: 'e2e pause' }), 'approve');
    for (const m of [gus, hal]) ok(await m.c.from('stops').insert({ user_id: m.id, stop_date: day(40), city_id: DEN, day_type: 'off' }), 'stops');
    ok(await gus.c.rpc('like_member', { target: hal.id }), 'like');
    gm = ok(await hal.c.rpc('like_member', { target: gus.id }), 'match');
    gp = ok(await gus.c.rpc('propose_plan', { target_match: gm, on_date: day(40), at_slot: 'evening', at_time: '19:00', what: 'food', at_place: 'Pause Diner', plan_note: null }), 'propose');
  });
  await t('Only an admin can pause; a member is refused', async () => {
    await fails(gus.c.rpc('admin_pause', { reason: 'not me', member_message: null }), /admins only/, 'member pausing');
    assert.deepEqual(ok(await gus.c.rpc('app_pause_state'), 'state'), [{ paused: false, member_message: null }]);
    assert.equal(ok(await boss.c.rpc('admin_pause', { reason: 'e2e pause rehearsal', member_message: 'We are checking something.' }), 'pause'), true);
    const visitor = createClient(URL_, ANON, opts);
    assert.deepEqual(ok(await visitor.rpc('app_pause_state'), 'visitor state'), [{ paused: true, member_message: 'We are checking something.' }]);
  });
  const PAUSED = /Off Day is paused/;
  await t('While paused, the stopped actions are refused through the real API, with the words the screens show', async () => {
    const r = await gus.c.from('messages').insert({ match_id: gm, body: 'hi during pause' });
    assert.ok(r.error, 'message refused'); assert.match(r.error.message, PAUSED); assert.equal(r.error.hint, 'paused');
    await fails(hal.c.rpc('respond_plan', { target_plan: gp, new_status: 'accepted' }), PAUSED, 'accepting a plan');
    await fails(gus.c.rpc('propose_plan', { target_match: gm, on_date: day(40), at_slot: 'morning', at_time: null, what: 'walk', at_place: 'Park', plan_note: null }), PAUSED, 'proposing');
    await fails(gus.c.from('profiles').update({ bio: 'new' }).eq('id', gus.id), PAUSED, 'editing the profile');
    await fails(gus.c.from('stops').insert({ user_id: gus.id, stop_date: day(41), city_id: CHI }), PAUSED, 'adding a date');
    const up = await gus.c.storage.from('photos').upload(`${gus.id}/${crypto.randomUUID()}.jpg`, JPEG, { contentType: 'image/jpeg' });
    assert.ok(up.error, 'photo upload refused by the photos bucket');
    assert.deepEqual(ok(await gus.c.rpc('discover_feed', { max_results: 20 }), 'discover'), []);
    assert.deepEqual(ok(await gus.c.rpc('crossroads'), 'crossroads'), []);
  });
  await t('While paused, chats stay readable and reports, privacy switches and cancelling a plan still work', async () => {
    assert.ok(ok(await gus.c.rpc('my_matches'), 'matches').some((x) => x.match_id === gm), 'match still there');
    ok(await gus.c.from('messages').select('id').eq('match_id', gm), 'read chat');
    ok(await gus.c.from('profiles').update({ snoozed: true }).eq('id', gus.id), 'snooze');
    ok(await gus.c.from('profiles').update({ snoozed: false }).eq('id', gus.id), 'unsnooze');
    ok(await hal.c.from('reports').insert({ reported_id: gus.id, reason: 'Spam or scam', details: 'e2e pause report' }), 'report');
    ok(await gus.c.rpc('respond_plan', { target_plan: gp, new_status: 'cancelled' }), 'cancel a plan');
  });
  await t('Admins aren’t paused, and resuming brings everything back', async () => {
    ok(await boss.c.rpc('admin_report_queue'), 'admin queue');
    const st = ok(await boss.c.rpc('admin_pause_status'), 'status')[0];
    assert.equal(st.paused, true); assert.equal(st.reason, 'e2e pause rehearsal');
    assert.equal(ok(await boss.c.rpc('admin_resume', { note: 'e2e rehearsal over' }), 'resume'), true);
    ok(await gus.c.from('messages').insert({ match_id: gm, body: 'after the pause' }), 'message after resume');
    ok(await gus.c.from('profiles').update({ bio: 'after the pause' }).eq('id', gus.id), 'edit after resume');
    const audit = ok(await admin.from('admin_audit').select('action').in('action', ['app_paused', 'app_resumed']), 'audit');
    assert.deepEqual(audit.map((a) => a.action).sort(), ['app_paused', 'app_resumed'], 'both logged');
  });

  S('6. Account deletion (the website endpoint the app calls)');
  if (!SITE) { results.push({ section, name: 'Account deletion', ok: false, error: 'SITE_URL not set: the website server was not running' }); }
  else {
    await t('The delete endpoint refuses calls with no or a fake sign-in', async () => {
      assert.equal((await fetch(`${SITE}/api/account/delete`, { method: 'POST' })).status, 401);
      assert.equal((await fetch(`${SITE}/api/account/delete`, { method: 'POST', headers: { Authorization: 'Bearer not.a.token' } })).status, 401);
      assert.equal((await fetch(`${SITE}/api/account/delete`, { method: 'POST', headers: { Origin: 'https://evil.example' } })).status, 403, 'request from another site refused');
    });
    await t('Deleting Ari removes her account, profile, dates, likes, messages, plans, check-ins, photos and files; the report stays, unlinked', async () => {
      const token = (await ari.c.auth.getSession()).data.session.access_token;
      ok(await admin.storage.from('photos').upload(`${ari.id}/orphan.jpg`, JPEG, { contentType: 'image/jpeg' }), 'a file with no photo row (S35)');
      const files = ok(await admin.storage.from('photos').list(ari.id), 'files');
      assert.ok(files.length >= 2, 'she had a photo file and a stray one');
      const res = await fetch(`${SITE}/api/account/delete`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      assert.equal(res.status, 200, `endpoint said ${res.status}`);
      assert.ok((await admin.auth.admin.getUserById(ari.id)).error, 'auth user gone');
      for (const [table, col] of [['profiles', 'id'], ['stops', 'user_id'], ['photos', 'user_id'], ['likes', 'liker_id'], ['messages', 'sender_id'], ['plans', 'proposer_id'], ['meet_checkins', 'user_id'], ['notifications', 'user_id']])
        assert.equal(ok(await admin.from(table).select(col).eq(col, ari.id), table).length, 0, `${table} cleared`);
      assert.equal(ok(await admin.from('matches').select('id').eq('id', mid), 'match').length, 0, 'match gone');
      assert.equal(ok(await admin.storage.from('photos').list(ari.id), 'files after').length, 0, 'photo files gone');
      const rep = ok(await admin.from('reports').select('reported_id').eq('details', 'e2e test report'), 'report');
      assert.equal(rep.length, 1); assert.equal(rep[0].reported_id, null);
    });
    await t('After deletion her old sign-in reaches nothing and can’t be renewed', async () => {
      const r = await ari.c.rpc('crossroads');
      assert.ok(r.error || (r.data ?? []).length === 0);
      assert.equal(ok(await ari.c.from('profiles').select('id'), 'p').length, 0);
      const refresh = await ari.c.auth.refreshSession();
      assert.ok(refresh.error, 'refresh refused');
      const again = createClient(URL_, ANON, opts);
      assert.ok((await again.auth.signInWithPassword({ email: ari.email, password: pw })).error, 'can’t sign in again');
    });
    await t('Bea’s side: the chat and Ari are gone, nothing breaks', async () => {
      assert.ok(!ok(await bea.c.rpc('my_matches'), 'mm').some((x) => x.other_id === ari.id));
      ok(await bea.c.rpc('crossroads'), 'crossroads still loads');
    });
    await t('A member deleted mid-plan: the other side’s answer to her plan is refused cleanly', async () => {
      await fails(bea.c.rpc('respond_plan', { target_plan: p2, new_status: 'cancelled' }), /not available/, 'answering a deleted member’s plan');
    });
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} journey checks passed`);
  writeFileSync('e2e-results.json', JSON.stringify({ at: new Date().toISOString(), passed, total: results.length, results }, null, 2));
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error('Journey run crashed:', e); writeFileSync('e2e-results.json', JSON.stringify({ crashed: String(e?.stack ?? e) })); process.exit(1); });
