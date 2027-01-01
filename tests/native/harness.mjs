// Native end-to-end harness: plays "the other phone" (Bea) and the review team against the private test backend
// while Maestro drives the real Android app as Ari. Local only: it refuses any non-local Supabase address.
// Usage: node tests/native/harness.mjs <step>   (state is kept in .native-state.json between steps)
import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const URL_ = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL_)) { console.error('Refusing: not a local test backend'); process.exit(2); }
const MAIL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);
const STATE = '.native-state.json';
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2));
const ok = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
async function signIn(email) {
  const c = createClient(URL_, ANON, opts);
  ok(await c.auth.signInWithPassword({ email, password: state.pw }), 'sign in ' + email);
  return c;
}
async function city(name) { return ok(await admin.from('cities').select('id').eq('name', name).limit(1).single(), name).id; }
async function ariId() {
  if (state.ariId) return state.ariId;
  const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
  const u = data.users.find((x) => x.email === state.ari);
  assert.ok(u, 'Ari has signed up in the app');
  return (state.ariId = u.id);
}
// Fictional full-size portraits (tests/native/fixtures/portraits, made by make.py: no real person), so screenshots
// show screens with real photo tone and contrast instead of a 1x1 white pixel stretched over the card (31 Dec).
const PORTRAIT = (who) => readFileSync(new URL(`./fixtures/portraits/${who}.jpg`, import.meta.url));
async function photo(c, id, who) {
  const path = `${id}/${crypto.randomUUID()}.jpg`;
  ok(await c.storage.from('photos').upload(path, who ? PORTRAIT(who) : JPEG, { contentType: 'image/jpeg' }), 'upload photo');
  ok(await c.from('photos').insert({ user_id: id, storage_path: path, position: 0 }), 'photo row');
}

const steps = {
  // Before 05b2: Bea proposes coffee in the morning (the third plan in the chat).
  async planThree() {
    const bea = await signIn(state.bea);
    state.plan3 = ok(await bea.rpc('propose_plan', { target_match: state.matchId, on_date: day(0), at_slot: 'morning', at_time: null, what: 'coffee', at_place: 'Union Station café', plan_note: null }), 'plan 3');
    save(); console.log('Bea proposed coffee in the morning');
  },
  async checkCountered() {
    const bea = await signIn(state.bea), id = await ariId();
    assert.equal(ok(await bea.from('plans').select('status').eq('id', state.plan3).single(), 'p3').status, 'countered', 'Bea sees her plan countered');
    const n = ok(await bea.from('plans').select('proposer_id, slot, kind, place, status').eq('replaces', state.plan3), 'new time');
    assert.equal(n.length, 1, 'one new time');
    assert.deepEqual([n[0].proposer_id, n[0].slot, n[0].kind, n[0].status], [id, 'afternoon', 'coffee', 'proposed'], 'Ari proposed the afternoon, same coffee, waiting for Bea');
    console.log('Bea sees "countered" and Ari\'s afternoon coffee waiting for her answer');
  },
  // Before 05d2 (like with a note, prototype): Eli, off in Denver today, has liked Ari (a plain like, no note).
  async eliLikesAri() {
    const DEN = await city('Denver');
    state.eli = `eli.${state.tag}@e2e.test`;
    const u = ok(await admin.auth.admin.createUser({ email: state.eli, password: state.pw, email_confirm: true }), 'user eli').user;
    state.eliId = u.id;
    ok(await admin.from('app_access').insert({ email: state.eli, note: 'native e2e' }), 'allowlist eli');
    const eli = await signIn(state.eli), boss = await signIn(state.boss);
    ok(await eli.from('profiles').insert({ id: state.eliId, first_name: 'Eli', birth_date: '1992-05-05', home_city_id: DEN, mode: 'date', terms_version: '2026-11-30', bio: 'Vinyl hunting on Broadway, then green chile somewhere loud.' }), 'Eli profile');
    await photo(eli, state.eliId);
    ok(await eli.from('stops').insert([{ user_id: state.eliId, stop_date: day(0), city_id: DEN, day_type: 'off' }]), 'Eli stop');
    ok(await eli.rpc('submit_for_review'), 'submit Eli'); ok(await boss.rpc('admin_approve', { target: state.eliId, note: 'native e2e' }), 'approve Eli');
    ok(await eli.rpc('like_member', { target: await ariId() }), 'Eli likes Ari');
    save(); console.log('Eli approved in Denver and has liked Ari');
  },
  // After 05d2: the note Ari typed on the phone made the match and is the chat's first message, from Ari.
  async checkNoteChat() {
    const id = await ariId();
    const [a, b] = [id, state.eliId].sort();
    const m = ok(await admin.from('matches').select('id, ended_at').eq('user_a', a).eq('user_b', b), 'match');
    assert.equal(m.length, 1, 'the note to Eli (who liked Ari) made a match'); assert.equal(m[0].ended_at, null);
    const like = ok(await admin.from('likes').select('note').eq('liker_id', id).eq('likee_id', state.eliId), 'like');
    assert.equal(like.length, 1); assert.equal(like[0].note, 'Which shop on Broadway? I collect vinyl on every tour.', 'the note is saved with the like');
    const msgs = ok(await admin.from('messages').select('sender_id, body').eq('match_id', m[0].id).order('id'), 'messages');
    assert.ok(msgs.length >= 1, 'the chat has a first message');
    assert.equal(msgs[0].sender_id, id, 'from Ari'); assert.equal(msgs[0].body, like[0].note, 'and it is the note');
    const eli = await signIn(state.eli);
    assert.ok(ok(await eli.rpc('my_matches'), 'mm').some((x) => x.other_id === id), 'Eli sees the match');
    console.log('note sent from the phone: saved with the like, made the match, and opens the chat for both, from Ari');
  },
  // Before 05g: Dee, also off in Denver today, is approved and has already liked Ari.
  async deeLikesAri() {
    const DEN = await city('Denver');
    state.dee = `dee.${state.tag}@e2e.test`;
    const u = ok(await admin.auth.admin.createUser({ email: state.dee, password: state.pw, email_confirm: true }), 'user dee').user;
    state.deeId = u.id;
    ok(await admin.from('app_access').insert({ email: state.dee, note: 'native e2e' }), 'allowlist dee');
    const dee = await signIn(state.dee), boss = await signIn(state.boss);
    ok(await dee.from('profiles').insert({ id: state.deeId, first_name: 'Dee', birth_date: '1993-03-03', home_city_id: DEN, mode: 'date', terms_version: '2026-11-30' }), 'Dee profile');
    await photo(dee, state.deeId, 'dee');
    ok(await dee.from('stops').insert([{ user_id: state.deeId, stop_date: day(0), city_id: DEN, day_type: 'off' }]), 'Dee stop');
    ok(await dee.rpc('submit_for_review'), 'submit Dee'); ok(await boss.rpc('admin_approve', { target: state.deeId, note: 'native e2e' }), 'approve Dee');
    ok(await dee.rpc('like_member', { target: await ariId() }), 'Dee likes Ari');
    save(); console.log('Dee approved in Denver and has liked Ari');
  },
  async checkUnmatched() {
    const id = await ariId();
    const [a, b] = [id, state.deeId].sort();
    const m = ok(await admin.from('matches').select('id, ended_at').eq('user_a', a).eq('user_b', b), 'match');
    assert.equal(m.length, 1, 'Ari and Dee matched from the phone');
    assert.ok(m[0].ended_at, 'the match is ended after Unmatch');
    const r = ok(await admin.from('reports').select('id').eq('reporter_id', id).eq('reported_id', state.deeId), 'reports');
    assert.equal(r.length, 0, 'unmatching reports nobody');
    console.log('matched, then unmatched from the phone; the match is ended and nobody was reported');
  },
  // For 05f: which day to pick in the date picker (three days from now), and whether that is next month.
  async pickDay() {
    const now = new Date(), t = new Date(Date.now() + 3 * 864e5);
    state.routeDay = t.toISOString().slice(0, 10); save();
    process.stdout.write(`${t.getDate()} ${t.getMonth() !== now.getMonth()}`);
  },
  async checkTravelSchedule() {
    const id = await ariId();
    const rows = ok(await admin.from('stops').select('stop_date, day_type, cities(name)').eq('user_id', id).eq('stop_date', state.routeDay), 'stops');
    assert.equal(rows.length, 1, 'the stop added on the phone is saved for ' + state.routeDay);
    assert.equal(rows[0].cities.name, 'Austin', 'in Austin');
    assert.equal(rows[0].day_type, 'off', 'changed to an off day');
    console.log('travel schedule: Austin on', state.routeDay, 'saved and changed to an off day');
  },
  // Before signing in again: empty the test mailbox so the next code read is the new one, not the first.
  async clearMail() { await fetch(MAIL + '/api/v1/messages', { method: 'DELETE' }).catch(() => null); console.log('test mailbox emptied'); },
  // Before the app starts: Ari's email on the access list; Bea and an admin exist, Bea approved and in Denver on day 10.
  async setup() {
    const tag = Date.now().toString(36);
    Object.assign(state, { tag, pw: 'Test-' + Math.random().toString(36).slice(2) + '!9', ari: `ari.${tag}@e2e.test`, bea: `bea.${tag}@e2e.test`, boss: `admin.${tag}@e2e.test` });
    ok(await admin.from('app_access').insert({ email: state.ari, note: 'native e2e (Ari, on the emulator)' }), 'allowlist Ari');
    const DEN = await city('Denver');
    for (const who of ['bea', 'boss']) {
      const u = ok(await admin.auth.admin.createUser({ email: state[who], password: state.pw, email_confirm: true }), 'user ' + who).user;
      state[who + 'Id'] = u.id;
      ok(await admin.from('app_access').insert({ email: state[who], note: 'native e2e' }), 'allowlist ' + who);
    }
    ok(await admin.from('admins').insert({ user_id: state.bossId }), 'admin');
    const bea = await signIn(state.bea), boss = await signIn(state.boss);
    ok(await bea.from('profiles').insert({ id: state.beaId, first_name: 'Bea', birth_date: '1991-04-04', home_city_id: DEN, mode: 'date', terms_version: '2026-11-30', bio: 'Record shops and rooftop bars.' }), 'Bea profile');
    ok(await boss.from('profiles').insert({ id: state.bossId, first_name: 'Boss', birth_date: '1985-01-01', home_city_id: DEN, mode: 'date', terms_version: '2026-11-30' }), 'admin profile');
    await photo(bea, state.beaId, 'bea'); await photo(boss, state.bossId, 'boss');
    ok(await bea.from('stops').insert([{ user_id: state.beaId, stop_date: day(0), city_id: DEN, day_type: 'off' }]), 'Bea stops');
    for (const c of [bea, boss]) ok(await c.rpc('submit_for_review'), 'submit');
    ok(await boss.rpc('admin_approve', { target: state.beaId, note: 'native e2e' }), 'approve Bea');
    save(); console.log('setup: Bea approved in Denver on', day(0), '; Ari allowed:', state.ari);
  },
  // The sign-in code from the local mail catcher (the app sent it).
  async otp() {
    // The local mail catcher is Mailpit in newer Supabase CLIs and Inbucket in older ones; try both.
    const box = state.ari.split('@')[0];
    const get = (u) => fetch(MAIL + u).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    const pick = (text) => (text ?? '').match(/\b(\d{6,10})\b/)?.[1];
    let seen = '';
    for (let i = 0; i < 40; i++) {
      const mp = await get('/api/v1/messages?limit=50');
      const to = (m) => JSON.stringify(m.To ?? m.to ?? '').toLowerCase();
      // Only Ari signs up by email in this test (the others are created directly), so the newest message is hers if
      // the address doesn't match exactly (the keyboard may have changed a character; the flow checks the screen).
      const hit = mp?.messages?.find((m) => to(m).includes(box)) ?? mp?.messages?.[0];
      if (hit && !to(hit).includes(box)) console.error(`note: newest email is to ${to(hit)}, expected ${state.ari}`);
      if (hit) { const m = await get(`/api/v1/message/${hit.ID}`); const c = pick(m?.Text) ?? pick(m?.HTML); if (c) { process.stdout.write(c); return; } }
      const ib = await get(`/api/v1/mailbox/${box}`);
      if (Array.isArray(ib) && ib.length) { const m = await get(`/api/v1/mailbox/${box}/${ib[ib.length - 1].id}`); const c = pick(m?.body?.text) ?? pick(m?.body?.html); if (c) { process.stdout.write(c); return; } }
      seen = `mailpit: ${mp ? (mp.messages ?? []).length + ' messages' : 'no answer'}; inbucket: ${ib ? 'answered' : 'no answer'}`;
      await sleep(1000);
    }
    throw new Error(`no sign-in email for ${state.ari} at ${MAIL} (${seen})`);
  },
  // Midway through onboarding: what the phone saved so far, including the photo picked from the gallery.
  async checkOnboardingSaved() {
    const id = await ariId();
    const prof = ok(await admin.from('profiles').select('first_name, birth_date, role_category_id').eq('id', id).single(), 'Ari profile');
    assert.equal(prof.first_name, 'Ari'); assert.ok(prof.birth_date); assert.ok(prof.role_category_id, 'work step saved');
    const photos = ok(await admin.from('photos').select('storage_path').eq('user_id', id), 'photos');
    assert.equal(photos.length, 1, 'one photo picked on the phone');
    const files = ok(await admin.storage.from('photos').list(id), 'files');
    assert.equal(files.length, 1, 'the photo file is in storage');
    assert.ok(files[0].metadata?.size > 1000, 'a real image, resized on the phone');
    console.log('Ari: profile, work and the photo picked on the phone are saved');
  },
  async approveAri() {
    const id = await ariId();
    const st = ok(await admin.from('profiles').select('status, bio').eq('id', id).single(), 's');
    assert.equal(st.status, 'in_review', 'the app sent Ari for review'); assert.match(st.bio ?? '', /tacos/);
    const stops = ok(await admin.from('stops').select('stop_date, day_type, city:cities(name)').eq('user_id', id), 'stops');
    assert.ok(stops.some((x) => x.stop_date === day(0) && x.city?.name === 'Denver' && x.day_type === 'off'), 'the date added on the phone: Denver, today, off day');
    const boss = await signIn(state.boss);
    ok(await boss.rpc('admin_approve', { target: id, note: 'native e2e' }), 'approve Ari');
    const bea = await signIn(state.bea);
    const r = await bea.rpc('like_member', { target: id });   // Bea likes Ari first, so Ari's like makes the match
    ok(r, 'Bea likes Ari'); assert.equal(r.data, null, 'no match yet');
    console.log('Ari approved; Bea has liked Ari');
  },
  // After Ari liked Bea and sent a message on the phone.
  async beaReplies() {
    const id = await ariId();
    const bea = await signIn(state.bea);
    const m = ok(await bea.rpc('my_matches'), 'matches').find((x) => x.other_id === id);
    assert.ok(m, 'the like on the phone made a match'); state.matchId = m.match_id;
    const msgs = ok(await bea.from('messages').select('sender_id, body').eq('match_id', m.match_id), 'messages');
    assert.ok(msgs.some((x) => x.sender_id === id && /Denver/.test(x.body)), 'Ari’s message from the phone arrived');
    ok(await bea.from('messages').insert({ match_id: m.match_id, body: 'Yes! Coffee on the 10th?' }), 'Bea replies');
    state.planId = ok(await bea.rpc('propose_plan', { target_match: m.match_id, on_date: day(0), at_slot: 'afternoon', at_time: '14:00', what: 'coffee', at_place: 'Union Station café', plan_note: null }), 'Bea proposes');
    save(); console.log('match', m.match_id, '; Ari’s message arrived; Bea replied and proposed coffee at 2:00 PM');
  },
  async checkAccepted() {
    const bea = await signIn(state.bea);
    const p = ok(await bea.from('plans').select('status').eq('id', state.planId).single(), 'plan');
    assert.equal(p.status, 'accepted', 'Ari accepted on the phone; Bea sees it');
    console.log('plan accepted on the phone; Bea sees accepted');
  },
  // After the accepted plan: Cal (approved, in Denver on day 10) for Discover, and a second plan from Bea to decline.
  async morePeople() {
    const DEN = await city('Denver');
    state.cal = `cal.${state.tag}@e2e.test`;
    const u = ok(await admin.auth.admin.createUser({ email: state.cal, password: state.pw, email_confirm: true }), 'user cal').user;
    state.calId = u.id;
    ok(await admin.from('app_access').insert({ email: state.cal, note: 'native e2e' }), 'allowlist cal');
    const cal = await signIn(state.cal), boss = await signIn(state.boss), bea = await signIn(state.bea);
    ok(await cal.from('profiles').insert({ id: state.calId, first_name: 'Cal', birth_date: '1990-02-02', home_city_id: DEN, mode: 'date', terms_version: '2026-11-30', bio: 'Record shops, a late lunch and somebody else’s show, as long as I’m not working it.' }), 'Cal profile');
    await photo(cal, state.calId, 'cal');
    ok(await cal.from('stops').insert([{ user_id: state.calId, stop_date: day(0), city_id: DEN, day_type: 'off' }]), 'Cal stop');
    ok(await cal.rpc('submit_for_review'), 'submit Cal'); ok(await boss.rpc('admin_approve', { target: state.calId, note: 'native e2e' }), 'approve Cal');
    // Like with a note (prototype): Cal replies to Ari's perfect off day, naming today in Denver.
    ok(await cal.rpc('like_with_note', { target: await ariId(), note: 'Long walks I can do. I know a taco place in Denver you’d love.', on_day: day(0) }), 'Cal note');
    state.plan2 = ok(await bea.rpc('propose_plan', { target_match: state.matchId, on_date: day(0), at_slot: 'evening', at_time: '19:00', what: 'drinks', at_place: 'Rooftop bar', plan_note: null }), 'plan 2');
    save(); console.log('Cal approved in Denver and sent Ari a note; Bea proposed drinks at 7:00 PM');
  },
  async checkDeclinedAndPassed() {
    const bea = await signIn(state.bea);
    assert.equal(ok(await bea.from('plans').select('status').eq('id', state.plan2).single(), 'p2').status, 'declined', 'Bea sees the second plan declined');
    const id = await ariId();
    assert.equal(ok(await admin.from('passes').select('user_id').eq('user_id', id).eq('target_id', state.calId), 'pass').length, 1, 'the swipe left on Cal is saved as a pass');
    console.log('declined on the phone; Bea sees declined; the Discover swipe on Cal saved as a pass');
  },
  async checkBlockedAndReported() {
    const id = await ariId();
    assert.equal(ok(await admin.from('blocks').select('blocker_id').eq('blocker_id', id).eq('blocked_id', state.beaId), 'block').length, 1, 'block saved');
    const rep = ok(await admin.from('reports').select('reason').eq('reporter_id', id).eq('reported_id', state.beaId), 'report');
    assert.equal(rep.length, 1, 'report saved'); assert.match(rep[0].reason, /Spam/);
    const bea = await signIn(state.bea);
    assert.ok(!ok(await bea.rpc('my_matches'), 'mm').some((x) => x.other_id === id), 'the chat ended for Bea too');
    console.log('report and block from the phone: saved for the team, chat ended for both');
  },
  async checkProfileEdited() {
    const id = await ariId();
    const p = ok(await admin.from('profiles').select('role_title, verification, birth_date, status').eq('id', id).single(), 'Ari profile');
    assert.equal(p.role_title, 'Stage manager', 'the role edited on the phone is saved');
    assert.equal(p.verification, 'unverified', 'verification untouched'); assert.equal(p.status, 'approved', 'still approved');
    assert.ok(p.birth_date, 'birth date kept');
    console.log('profile edited on the phone: role saved; verification, status and birth date untouched');
  },
  async checkDeleted() {
    const id = await ariId();
    const u = await admin.auth.admin.getUserById(id);
    assert.ok(u.error || !u.data?.user, 'Ari’s account is gone');
    for (const t of ['profiles', 'photos', 'stops', 'messages', 'plans']) {
      const col = t === 'profiles' ? 'id' : t === 'messages' ? 'sender_id' : t === 'plans' ? 'proposer_id' : 'user_id';
      assert.equal(ok(await admin.from(t).select(col).eq(col, id), t).length, 0, `${t} removed`);
    }
    const files = ok(await admin.storage.from('photos').list(id), 'files');
    assert.equal(files.length, 0, 'photo files removed');
    const bea = await signIn(state.bea);
    assert.ok(!ok(await bea.rpc('my_matches'), 'mm').some((x) => x.other_id === id), 'gone from Bea’s matches');
    console.log('account deleted from the phone: account, profile, photos and files, dates, messages and plans removed');
  },
};
const step = process.argv[2];
if (!steps[step]) { console.error('steps:', Object.keys(steps).join(', ')); process.exit(2); }
steps[step]().catch((e) => { console.error(`✗ ${step}: ${e.message}`); process.exit(1); });
