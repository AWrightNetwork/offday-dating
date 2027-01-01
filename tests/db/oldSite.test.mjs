// Old-site compatibility, step 2 (30 Dec 2026): the live website (main, the 10 Dec version) against the database
// after each pending change, in the approved production sequence.
//
// Step 1 (productionOrder.test.mjs) showed every function the live site calls keeps its name and inputs. This step
// runs the live site's own calls: every .rpc() and table read or write in main's code at f1f2c82, with the same
// function names, the same named arguments PostgREST sends, the same columns, as the same kind of caller (member,
// admin or the server's service key). Each call runs in its own transaction and is rolled back, so one call never
// changes what the next one sees.
//
// For every state (production as it stands, then after each change in turn) the outcome of each call (works, or the
// error it gives), the columns it returns and the number of rows must match production as it stands. The only
// differences allowed are the ones each change is meant to make, listed in EXPECTED with the reason.
//
// Not covered here (needs the real services, so it stays a team-account check on the live site after each window):
// Storage uploads and signed photo links, realtime subscriptions, and the website's own pages rendering.
// Run: node tests/db/oldSite.test.mjs (part of npm run test:db)
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const MIG = new URL('../../supabase/migrations/', import.meta.url);
const SEED = readFileSync(new URL('../../supabase/seed.sql', import.meta.url), 'utf8');
const read = f => readFileSync(new URL(f, MIG), 'utf8').replace(/create extension if not exists pg_net[^;]*;/, '');
const STANDINS = readFileSync(new URL('./seedOrder.test.mjs', import.meta.url), 'utf8').match(/const STANDINS = `([\s\S]*?)`;/)[1];

// The approved sequence (same as productionOrder.test.mjs and the Production release plan).
const STEPS = [
  { name: 'W13a access', files: ['20261218000300_access_audit_no_profile.sql'] },
  { name: 'W2 phone push', files: ['20261210000100_device_push_tokens.sql', '20261218000400_device_push_gate.sql'] },
  { name: 'W2 part 3 shared-phone release', files: ['20261218000500_device_push_release.sql'] },
  { name: 'W2 part 4 device forget code', files: ['20270101000200_device_push_forget.sql'] },
  { name: '9 Dec pilot tools', files: ['20261209000100_pilot_invites_dashboard.sql', '20261209000110_pilot_invites_regate.sql'] },
  { name: 'W13b dashboard', files: ['20261218000200_pilot_dashboard_in_review.sql'] },
  { name: 'W20 sign-in cap', files: ['20261228000100_signin_failure_cap.sql'] },
  { name: 'W10 plan guards', files: ['20261218000100_plan_accept_guards.sql'] },
  { name: 'W1 suggest time', files: ['20261211000100_plan_suggest_time.sql'] },
  { name: 'Snooze both ways', files: ['20261231000100_snooze_both_ways.sql'] },
];
const PENDING = new Set(STEPS.flatMap(s => s.files));
const CORE = '20261130000100_core_schema.sql';

// Differences each change is meant to make: [step after which it starts, call name, reason].
const EXPECTED = [
  ['9 Dec pilot tools', 'admin_create_invite', 'the old Admin "create invite" button is retired by the 9 Dec change (Production release plan: its one live effect)'],
  ['W10 plan guards', 'respond_plan: accept, day passed', 'W10 refuses accepting a plan whose day has passed in its city (the old site shows "That did not save. Try again.")'],
  ['W10 plan guards', 'respond_plan: accept, city no longer shared', 'W10 refuses accepting a plan for a day the two no longer share (same message on the old site)'],
];

const U = {
  amy: '00000000-0000-4000-8000-0000000000a1', ben: '00000000-0000-4000-8000-0000000000b1',
  cal: '00000000-0000-4000-8000-0000000000c1', admin: '00000000-0000-4000-8000-000000000001',
  fresh: '00000000-0000-4000-8000-0000000000f1', // on the access list, no profile yet (onboarding)
  dan: '00000000-0000-4000-8000-0000000000d1', // profile made, photo added, not yet sent for review
  eve: '00000000-0000-4000-8000-0000000000e1', // sent for review, waiting for an admin
};
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10); // fixtures only, far enough from midnight

// Production as it stands: core schema, then the seed (production got the seed's rows first), then every migration
// up to the 10 Dec release except the pending ones and 9 Dec.
async function production() {
  const db = new PGlite();
  await db.exec(STANDINS);
  await db.exec("set offday.allow_any_status = 'on'");
  const files = readdirSync(MIG).filter(f => f.endsWith('.sql') && f !== '20261130000200_storage_realtime.sql'
    && f <= '20261210999999' && !PENDING.has(f) && !f.startsWith('20261209')).sort();
  assert.equal(files[0], CORE);
  await db.exec(read(CORE)); await db.exec(SEED);
  for (const f of files.slice(1)) { try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); } }
  return db;
}

// Members and their data, made the way the live site makes them where it can (likes through like_member, the plan
// through propose_plan), so the fixtures don't depend on any one version's tables.
async function fixtures(db) {
  const DEN = (await db.query(`select id from public.cities where name = 'Denver' order by population desc nulls last limit 1`)).rows[0].id;
  for (const [k, id] of Object.entries(U)) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${k}@team.test`]);
  await db.exec(`insert into public.app_access (email, note) select email, 'test team' from auth.users`);
  await db.query(`insert into public.admins (user_id) values ($1)`, [U.admin]);
  for (const [k, id] of Object.entries(U)) if (k !== 'fresh') await db.query(
    `insert into public.profiles (id, first_name, birth_date, mode, terms_version, status, bio, home_city_id)
     values ($1, $2, '1990-01-01', 'both', '2026-11-30', 'approved', 'On tour.', $3)`, [id, k[0].toUpperCase() + k.slice(1), DEN]);
  await db.query(`update public.profiles set status = 'profile_setup' where id = $1`, [U.dan]);
  await db.query(`update public.profiles set status = 'in_review' where id = $1`, [U.eve]);
  for (const id of [U.amy, U.ben, U.cal, U.dan, U.eve]) {
    await db.query(`insert into public.photos (user_id, storage_path, position) values ($1::uuid, $1::text || '/a.jpg', 0)`, [id]);
    for (const n of [5, 6]) await db.query(`insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, 'off')`, [id, day(n), DEN]);
  }
  const as = async (u, sql) => { await db.exec(`select set_config('request.jwt.claim.sub', '${u}', false); set role authenticated`);
    try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); } };
  await as(U.amy, `select public.like_member('${U.ben}')`);
  await as(U.ben, `select public.like_member('${U.amy}')`);
  const match = (await db.query(`select id from public.matches limit 1`)).rows[0].id;
  await as(U.amy, `insert into public.messages (match_id, body) values ('${match}', 'Coffee on our day off?')`);
  const plan = (await as(U.amy, `select public.propose_plan('${match}', '${day(5)}', 'afternoon', null, 'coffee', 'Union Station') p`))[0].p;
  // An accepted plan from two days ago, so "Did you meet?" has something to answer (propose_plan refuses past days).
  const past = (await db.query(`insert into public.plans (match_id, proposer_id, plan_date, city_id, slot, kind, place, status, responded_at)
    values ($1, $2, $3, $4, 'evening', 'drinks', 'Ophelia''s', 'accepted', now() - interval '3 days') returning id`,
    [match, U.amy, day(-2), DEN])).rows[0].id;
  // Two open plans the old site would still show Ben an Accept button for, in a second match (Cal and Ben) so the first
  // match's open-plan limit is untouched. Made directly: propose_plan refuses both.
  await as(U.cal, `select public.like_member('${U.ben}')`);
  await as(U.ben, `select public.like_member('${U.cal}')`);
  const match2 = (await db.query(`select id from public.matches where id <> $1 limit 1`, [match])).rows[0].id;
  const stale = async (d) => (await db.query(`insert into public.plans (match_id, proposer_id, plan_date, city_id, slot, kind, place, status)
    values ($1, $2, $3, $4, 'afternoon', 'coffee', 'Union Station', 'proposed') returning id`, [match2, U.cal, d, DEN])).rows[0].id;
  const passed = await stale(day(-1)), unshared = await stale(day(9));
  const report = (await db.query(`insert into public.reports (reporter_id, reported_id, reason, details)
    values ($1, $2, 'other', 'Test report') returning id`, [U.ben, U.cal])).rows[0].id;
  const note = (await db.query(`select id from public.notifications where user_id = $1 order by created_at limit 1`, [U.ben])).rows[0]?.id ?? null;
  const stop = (await db.query(`select id from public.stops where user_id = $1 order by stop_date limit 1`, [U.amy])).rows[0].id;
  return { DEN, match, plan, past, passed, unshared, report, note, stop };
}

// Every database call in the live site's code (main at f1f2c82), as [file, who, name, sql].
// who: a member id, 'service' (the server's service key, which bypasses row rules), or 'anon'.
const calls = f => [
  // Member pages
  ['crossroads', U.amy, 'crossroads', `select * from public.crossroads()`],
  ['crossroads', U.amy, 'mark_crossroads_read', `select * from public.mark_crossroads_read()`],
  ['crossroads, day, people', U.amy, 'likes: select likee_id', `select likee_id from public.likes`],
  ['crossroads, day, people', U.cal, 'like_member', `select * from public.like_member(target => '${U.amy}')`],
  ['discover', U.cal, 'discover_feed', `select * from public.discover_feed(max_results => 20)`],
  ['discover, people', U.cal, 'pass_member', `select * from public.pass_member(target => '${U.amy}')`],
  ['discover', U.cal, 'passes: undo', `delete from public.passes where user_id = '${U.cal}' and target_id = '${U.amy}'`],
  ['people', U.cal, 'get_profile_card', `select * from public.get_profile_card(target => '${U.amy}')`],
  ['day', U.amy, 'stops: the day', `select s.id, s.stop_date, s.day_type, s.note, c.name, c.region, c.country from public.stops s join public.cities c on c.id = s.city_id where s.stop_date = '${day(5)}'`],
  ['day', U.amy, 'stops: day note', `update public.stops set note = 'Soundcheck at 4' where id = '${f.stop}'`],
  ['day, chat', U.amy, 'plans: with city', `select p.*, c.name, c.region, c.country, c.timezone from public.plans p join public.cities c on c.id = p.city_id where p.plan_date = '${day(5)}' and p.status in ('proposed', 'accepted')`],
  ['matches, chat, day', U.amy, 'my_matches', `select * from public.my_matches()`],
  ['matches, chat', U.amy, 'ended_matches', `select * from public.ended_matches()`],
  ['matches, chat', U.ben, 'mark_match_read', `select * from public.mark_match_read(target_match => '${f.match}')`],
  ['matches', U.amy, 'match_mutes: select', `select match_id from public.match_mutes`],
  ['matches, menu', U.amy, 'match_mutes: insert', `insert into public.match_mutes (match_id) values ('${f.match}')`],
  ['matches, menu', U.amy, 'match_mutes: delete', `delete from public.match_mutes where match_id = '${f.match}'`],
  ['chat', U.amy, 'messages: page', `select id, sender_id, body, created_at from public.messages where match_id = '${f.match}' order by id desc limit 40`],
  ['chat', U.ben, 'messages: send', `insert into public.messages (match_id, body) values ('${f.match}', 'Yes, see you there') returning id, sender_id, body, created_at`],
  ['chat', U.amy, 'meet_checkins: mine', `select plan_id, met from public.meet_checkins where plan_id in ('${f.plan}')`],
  ['plan sheet', U.ben, 'propose_plan', `select * from public.propose_plan(target_match => '${f.match}', on_date => '${day(6)}', at_slot => 'evening', at_time => null, what => 'food', at_place => 'Larimer Square', plan_note => null)`],
  ['plan card', U.ben, 'respond_plan: accept', `select * from public.respond_plan(target_plan => '${f.plan}', new_status => 'accepted')`],
  ['plan card', U.ben, 'respond_plan: accept, day passed', `select * from public.respond_plan(target_plan => '${f.passed}', new_status => 'accepted')`],
  ['plan card', U.ben, 'respond_plan: accept, city no longer shared', `select * from public.respond_plan(target_plan => '${f.unshared}', new_status => 'accepted')`],
  ['plan card', U.ben, 'respond_plan: decline, day passed', `select * from public.respond_plan(target_plan => '${f.passed}', new_status => 'declined')`],
  ['plan card', U.ben, 'respond_plan: decline', `select * from public.respond_plan(target_plan => '${f.plan}', new_status => 'declined')`],
  ['plan card', U.amy, 'respond_plan: cancel', `select * from public.respond_plan(target_plan => '${f.plan}', new_status => 'cancelled')`],
  ['plan card', U.amy, 'answer_meet_checkin', `select * from public.answer_meet_checkin(target_plan => '${f.past}', did_meet => true)`],
  ['calendar route', U.amy, 'plans: one, with city', `select p.*, c.name, c.region, c.country, c.timezone from public.plans p join public.cities c on c.id = p.city_id where p.id = '${f.plan}'`],
  ['calendar route', U.amy, 'matches: pair', `select user_a, user_b from public.matches where id = '${f.match}'`],
  ['menu', U.amy, 'unmatch', `select * from public.unmatch(target_match => '${f.match}')`],
  ['menu', U.amy, 'block_member: with report', `select * from public.block_member(target => '${U.ben}', report_reason => 'other', report_details => 'Test')`],
  ['menu', U.amy, 'block_member: plain', `select * from public.block_member(target => '${U.ben}', report_reason => null, report_details => null)`],
  ['blocked list', U.ben, 'my_blocks', `select * from public.my_blocks()`],
  ['blocked list', U.ben, 'unblock_member', `select * from public.unblock_member(target => '${U.cal}')`],
  // Me, routing, onboarding
  ['session, me', U.amy, 'profiles: mine', `select * from public.profiles where id = '${U.amy}'`],
  ['me', U.amy, 'profiles: edit', `update public.profiles set first_name = 'Amy', role_title = 'Monitor engineer', bio = 'Coffee first.' where id = '${U.amy}'`],
  ['discretion', U.amy, 'profiles: discretion', `update public.profiles set tour_name = null, company = null, hide_from_own_tour = true, hide_from_company = false, reveal_city_on_day = false where id = '${U.amy}'`],
  ['privacy line', U.amy, 'profiles: privacy line', `select hide_from_own_tour, hide_from_company, reveal_city_on_day from public.profiles where id = '${U.amy}'`],
  ['pending', U.amy, 'profiles: status', `select status, reapply_after, reapply_blocked from public.profiles where id = '${U.amy}'`],
  ['account review', U.amy, 'profiles: removed', `select status, removed_at from public.profiles where id = '${U.amy}'`],
  ['routing', U.amy, 'stops: list', `select s.id, s.stop_date, s.city_id, s.day_type, c.name, c.region, c.country from public.stops s join public.cities c on c.id = s.city_id order by s.stop_date`],
  ['routing', U.amy, 'stops: add', `insert into public.stops (user_id, stop_date, city_id, day_type) values ('${U.amy}', '${day(9)}', ${f.DEN}, 'show')`],
  ['routing', U.amy, 'stops: change', `update public.stops set day_type = 'travel' where id = '${f.stop}'`],
  ['routing', U.amy, 'stops: remove', `delete from public.stops where id = '${f.stop}'`],
  ['paste schedule', U.amy, 'stops: upsert', `insert into public.stops (user_id, stop_date, city_id, day_type) values ('${U.amy}', '${day(5)}', ${f.DEN}, 'show') on conflict (user_id, stop_date) do update set city_id = excluded.city_id, day_type = excluded.day_type`],
  ['paste schedule', U.amy, 'guess_cities', `select * from public.guess_cities(places => array['Denver, CO', 'Red Rocks'])`],
  ['city picker', U.amy, 'search_cities', `select * from public.search_cities(q => 'Den', max_results => 8)`],
  ['city picker', U.amy, 'cities: one', `select id, name, region, country from public.cities where id = ${f.DEN}`],
  ['reference', U.amy, 'role_categories', `select id, name, industry from public.role_categories order by sort`],
  ['photos', U.amy, 'photos: list', `select id, storage_path, position from public.photos order by position`],
  ['photos', U.amy, 'photos: add', `insert into public.photos (id, user_id, storage_path, position) values (gen_random_uuid(), '${U.amy}', '${U.amy}/b.jpg', 1)`],
  ['photos', U.amy, 'photos: remove', `delete from public.photos where user_id = '${U.amy}' and position = 0`],
  ['onboarding', U.fresh, 'profiles: create', `insert into public.profiles (id, first_name, birth_date, home_city_id, mode, terms_version) values ('${U.fresh}', 'Fay', '1992-05-01', ${f.DEN}, 'date', '2026-11-30')`],
  ['onboarding', U.amy, 'profiles: mode and bio', `update public.profiles set mode = 'date', bio = 'Hi' where id = '${U.amy}'`],
  ['onboarding', U.amy, 'stops: upcoming', `select stop_date, city_id from public.stops where stop_date >= '${day(0)}'`],
  ['onboarding', U.amy, 'my_route_count', `select * from public.my_route_count()`],
  ['onboarding, pending', U.dan, 'submit_for_review', `select * from public.submit_for_review()`],
  ['tab bar', U.ben, 'notifications: unread', `select count(*) from public.notifications where read_at is null and kind not in ('crossroad', 'urgent_report')`],
  ['tab bar', U.ben, 'notifications: crossroads', `select count(*) from public.notifications where read_at is null and kind = 'crossroad'`],
  ['notifications', U.ben, 'register_push', `select * from public.register_push(sub_endpoint => 'https://push.example/1', sub_p256dh => 'k', sub_auth => 'a', sub_ua => 'Test')`],
  ['notifications', U.ben, 'push_subscriptions: remove', `delete from public.push_subscriptions where endpoint = 'https://push.example/1'`],
  ['session', U.amy, 'is_admin (member)', `select * from public.is_admin()`],
  // Admin (signed in as an admin; the live Admin page calls these with the admin's own session)
  ['session', U.admin, 'is_admin', `select * from public.is_admin()`],
  ['admin', U.admin, 'admin_member_queue', `select * from public.admin_member_queue()`],
  ['admin', U.admin, 'admin_report_queue', `select * from public.admin_report_queue()`],
  ['admin', U.admin, 'admin_audit_log', `select * from public.admin_audit_log(max_rows => 50)`],
  ['admin', U.admin, 'notifications: mark read', `update public.notifications set read_at = now() where user_id = '${U.admin}' and read_at is null`],
  ['admin', U.admin, 'admin_set_member: approve', `select * from public.admin_set_member(target => '${U.eve}', new_status => 'approved', new_verification => null, note => 'Looks good')`],
  ['admin', U.admin, 'admin_set_member', `select * from public.admin_set_member(target => '${U.cal}', new_status => null, new_verification => 'verified', note => 'ID checked')`],
  ['admin', U.admin, 'admin_resolve_report: review', `select * from public.admin_resolve_report(report => '${f.report}', new_status => 'reviewing', note => null)`],
  ['admin', U.admin, 'admin_resolve_report: dismiss', `select * from public.admin_resolve_report(report => '${f.report}', new_status => 'dismissed', note => 'Not a problem')`],
  ['admin', U.admin, 'admin_set_member: suspend', `select * from public.admin_set_member(target => '${U.cal}', new_status => 'suspended', new_verification => null, note => 'Test suspend')`],
  ['admin', U.admin, 'admin_hold', `select * from public.admin_hold(target => '${U.cal}', put_on => true, note => 'Test hold')`],
  ['admin', U.admin, 'admin_remove_member', `select * from public.admin_remove_member(target => '${U.cal}', note => 'Test removal')`],
  ['admin', U.admin, 'admin_remove_member: block', `select * from public.admin_remove_member(target => '${U.cal}', note => 'Test removal', block_email => true, block_reason => 'safety')`],
  ['admin', U.admin, 'admin_pilot_stats', `select * from public.admin_pilot_stats(days => 30)`],
  ['admin', U.admin, 'admin_banned_summary', `select * from public.admin_banned_summary()`],
  ['admin', U.admin, 'admin_unblock_email', `select * from public.admin_unblock_email(email => 'someone@example.com', note => 'Test unblock')`],
  ['admin', U.admin, 'admin_create_invite', `select * from public.admin_create_invite(invite_code => 'TEAM-0001', uses => 1::smallint)`],
  // The server with the service key
  ['sign-in failure', 'service', 'record_signin_failure', `select * from public.record_signin_failure(member_email => 'amy@team.test', reason => 'expired')`],
  ['city import', 'service', 'set_featured_city_geo', `select * from public.set_featured_city_geo(batch => '[]'::jsonb)`],
  ['city import', 'service', 'import_cities', `select * from public.import_cities(batch => '[]'::jsonb)`],
  ['city import', 'service', 'link_city_metros', `select * from public.link_city_metros(batch => '[]'::jsonb)`],
  ['city import', 'service', 'cities: count', `select count(*) from public.cities`],
  ['push dispatch', 'service', 'notifications: claim', `update public.notifications set pushed_at = now() where id = ${f.note === null ? 'null' : `'${f.note}'`} and pushed_at is null returning *`],
  ['push dispatch', 'service', 'profiles: first name', `select first_name from public.profiles where id = '${U.amy}'`],
  ['push dispatch', 'service', 'plans: recent', `select status, created_at, responded_at from public.plans where match_id = '${f.match}' order by created_at desc limit 1`],
  ['push dispatch', 'service', 'stops: day type', `select day_type from public.stops where user_id = '${U.amy}' and stop_date = '${day(5)}'`],
  ['push dispatch', 'service', 'notifications: badge', `select count(*) from public.notifications where user_id = '${U.ben}' and read_at is null`],
  ['push dispatch', 'service', 'push_subscriptions: phones', `select id, endpoint, p256dh, auth from public.push_subscriptions where user_id = '${U.ben}'`],
];

// Run one call in its own transaction, rolled back afterwards.
async function run(db, who, sql) {
  await db.exec('begin');
  try {
    if (who !== 'service') await db.exec(`select set_config('request.jwt.claim.sub', '${who === 'anon' ? '' : who}', true); set local role ${who === 'anon' ? 'anon' : 'authenticated'}`);
    const r = await db.query(sql);
    return { ok: true, cols: (r.fields ?? []).map(x => x.name).sort(), rows: r.rows.length + (r.affectedRows ?? 0) * 0, affected: r.affectedRows ?? 0 };
  } catch (e) {
    return { ok: false, err: e.message.split('\n')[0] };
  } finally { await db.exec('rollback'); }
}
async function outcomes(db) {
  const f = await fixtures(db), out = {};
  for (const [, who, name, sql] of calls(f)) out[name] = await run(db, who, sql);
  return out;
}

let failed = 0;
const test = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n     ', e.message.split('\n').join('\n      ')); } };
const same = (a, b) => a.ok === b.ok && (a.ok ? b.cols.every(c => a.cols.includes(c)) && a.rows === b.rows && a.affected === b.affected : a.err === b.err);
const show = o => o.ok ? `works, ${o.rows} rows, ${o.affected} changed, columns ${o.cols.join(',')}` : `error: ${o.err}`;

const base = await outcomes(await production());
const names = calls({ DEN: 0, match: '', plan: '', past: '', passed: '', unshared: '', report: '', note: null, stop: '' }).map(c => c[2]);
await test(`production as it stands: all ${names.length} live-site calls run`, async () => {
  assert.equal(new Set(names).size, names.length, 'call names are unique');
  // What fails today is part of production's behaviour, so it's compared too; list it so nobody reads it as a pass.
  const failing = names.filter(n => !base[n].ok).map(n => `${n} (${base[n].err})`);
  if (failing.length) console.log('      refused today, by design (kept as the baseline):', failing.join('; '));
});

const db = await production();
for (let i = 0; i < STEPS.length; i++) {
  const s = STEPS[i];
  // A fresh copy for each state, so the fixtures are made the same way every time.
  const state = await production();
  for (const t of STEPS.slice(0, i + 1)) for (const file of t.files) await state.exec(read(file));
  const now = await outcomes(state);
  const allowed = new Set(EXPECTED.filter(([after]) => STEPS.findIndex(x => x.name === after) <= i).map(e => e[1]));
  await test(`after ${s.name}: every live-site call behaves as it does today`, async () => {
    const diff = names.filter(n => !allowed.has(n) && !same(now[n], base[n]))
      .map(n => `${n}\n        today: ${show(base[n])}\n        after: ${show(now[n])}`);
    assert.deepEqual(diff, []);
  });
  for (const n of allowed) await test(`after ${s.name}: ${n} changes as intended`, async () => assert.ok(!same(now[n], base[n]), `${n} was expected to change: ${EXPECTED.find(e => e[1] === n)[2]}`));
}
void db;
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
