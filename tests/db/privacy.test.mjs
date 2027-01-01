// Privacy and security tests for the Off Day database.
// Runs the real migration in an in-memory Postgres (PGlite), with a small stand-in for
// Supabase's auth schema, then tries to break every privacy rule as different members.
// Run: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const db = new PGlite();
const results = [];
async function test(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, err: e.message }); }
}

// ---- Supabase stand-ins (auth.users, auth.uid(), roles) ----
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  -- Test users get an address. Once the gate exists, everyone except '@outsider.test' is on the access list.
  create function auth.default_email() returns trigger language plpgsql as
    $$ begin new.email := coalesce(new.email, new.id::text || '@team.test'); return new; end $$;
  create trigger default_email before insert on auth.users for each row execute function auth.default_email();
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  -- Supabase Vault stand-in (holds the banned-email key)
  create schema vault;
  create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
  create function vault.create_secret(secret text, name text, description text default null) returns uuid language sql as
    $$ insert into vault.decrypted_secrets values (name, secret); select gen_random_uuid() $$;
`);
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000100_core_schema.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/seed.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000300_entertainment_roles.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000500_global_cities_schema.sql', import.meta.url), 'utf8'));
await db.exec(`insert into public.cities (name, region, country, timezone, ascii_name, population, metro_id)
  select 'Inglewood', 'CA', 'US', 'America/Los_Angeles', 'Inglewood', 107000, id from public.cities where name = 'Los Angeles';
  insert into public.cities (name, region, country, timezone, ascii_name, population) values
  ('Lagos', null, 'NG', 'Africa/Lagos', 'Lagos', 9000000), ('Las Palmas', null, 'ES', 'Atlantic/Canary', 'Las Palmas', 380000);
  update public.cities set population = 3900000 where name = 'Los Angeles';`);
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000510_city_import_functions.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000600_off_day_plans.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000700_unmatch_and_mute.sql', import.meta.url), 'utf8'));
// pg_net stand-in: records the calls the database would make.
await db.exec(`create schema if not exists net; create table net.calls (url text, body jsonb);
  create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
  language sql as $$ insert into net.calls values (url, body) returning 1::bigint $$;`);
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000800_push_notifications.sql', import.meta.url), 'utf8')
  .replace(/create extension if not exists pg_net[^;]*;/, ''));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000100_report_after_unmatch.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000200_rate_limits.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000300_content_filter.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000400_data_retention.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000500_blocked_list.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000600_role_names.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000700_route_count.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000800_more_travel_roles.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201001000_day_notes.sql', import.meta.url), 'utf8'));
const WORLD = JSON.parse(readFileSync(new URL('../../data/world-cities.json', import.meta.url), 'utf8'));

const U = {
  admin: '00000000-0000-4000-8000-000000000001', amy: '00000000-0000-4000-8000-0000000000a1',
  ben: '00000000-0000-4000-8000-0000000000b1', cal: '00000000-0000-4000-8000-0000000000c1',
  dee: '00000000-0000-4000-8000-0000000000d1', eve: '00000000-0000-4000-8000-0000000000e1',
};
for (const id of Object.values(U)) await db.query('insert into auth.users (id) values ($1)', [id]);
await db.query('insert into public.admins (user_id) values ($1)', [U.admin]);

const city = async (n) => (await db.query('select id from public.cities where name = $1', [n])).rows[0].id;
const DEN = await city('Denver'), KC = await city('Kansas City'), OMA = await city('Omaha'), CHI = await city('Chicago');
const day = (n) => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };

// Run SQL as a signed-in member (or anon when user is null). Always resets afterwards.
async function as(user, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user || ''}', false);`);
  await db.exec(user ? 'set role authenticated' : 'set role anon');
  try { return (await db.query(sql, params)).rows; }
  finally { await db.exec('reset role'); }
}
const fails = async (p, re) => { let ok = false; try { await p; } catch (e) { ok = re ? re.test(e.message) : true; if (!ok) throw new Error('wrong error: ' + e.message); } if (!ok) throw new Error('expected an error, call succeeded'); };

// ---- members create their own profiles and routing ----
const mk = (u, name, extra = '') => as(u, `insert into public.profiles (id, first_name, birth_date, mode, terms_version${extra ? ', ' + extra.split('=')[0] : ''}) values ($1, $2, '1994-05-01', 'both', '2026-11-30'${extra ? ', ' + extra.split('=')[1] : ''})`, [u, name]);
await mk(U.admin, 'Aubrey');
await mk(U.amy, 'Amy', "tour_name='Spring Arena Run'");
await mk(U.ben, 'Ben', "tour_name='Velvet Hours Tour'");
await mk(U.cal, 'Cal', "tour_name='spring arena run'");   // same tour as Amy, different spelling
await mk(U.dee, 'Dee');
await mk(U.eve, 'Eve');
await as(U.amy, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1,$2,$3,$6), ($1,$4,$5,$7)', [U.amy, day(5), DEN, day(6), KC, 'off', 'show']);
await as(U.ben, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1,$2,$3,$6), ($1,$4,$5,$7)', [U.ben, day(5), DEN, day(6), OMA, 'show', 'show']);
await as(U.cal, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [U.cal, day(5), DEN]);
await as(U.dee, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [U.dee, day(5), DEN]);
await as(U.eve, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [U.eve, day(20), CHI]);

// ---------------------------------------------------------------- tests
await test('Anonymous visitors cannot read profiles', () => fails(as(null, 'select * from public.profiles'), /permission denied/));
await test('Anonymous visitors cannot call discover', () => fails(as(null, 'select * from public.discover_feed()'), /permission denied/));

await test('Under-18 birth date is rejected', async () => {
  await db.query("insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f1')");
  await fails(as('00000000-0000-4000-8000-0000000000f1', `insert into public.profiles (id, first_name, birth_date, terms_version) values ('00000000-0000-4000-8000-0000000000f1', 'Kid', $1, 'v1')`, [day(-365 * 17)]), /adults_only/);
});
await test('A member cannot create a profile for someone else', async () => {
  await db.query("insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f2')");
  await fails(as(U.amy, `insert into public.profiles (id, first_name, birth_date, terms_version) values ('00000000-0000-4000-8000-0000000000f2', 'X', '1990-01-01', 'v1')`), /row-level security/);
});
await test('A member cannot approve or verify themselves', () => fails(as(U.amy, "update public.profiles set status = 'approved', verification = 'verified' where id = $1", [U.amy]), /permission denied/));
await test('A member cannot change their birth date after signup', () => fails(as(U.amy, "update public.profiles set birth_date = '2001-01-01' where id = $1", [U.amy]), /permission denied/));

await test('A member reads only their own profile row (tour name, company, birth date stay private)', async () => {
  const rows = await as(U.amy, 'select id from public.profiles');
  assert.deepEqual(rows.map((r) => r.id), [U.amy]);
});
await test('A member cannot list anyone else\'s routing', async () => {
  const rows = await as(U.amy, 'select user_id from public.stops');
  assert.ok(rows.every((r) => r.user_id === U.amy) && rows.length === 2);
});
await test('A member cannot add stops to someone else\'s routing', () => fails(as(U.amy, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [U.ben, day(9), DEN]), /row-level security/));
await test('Internal helpers (shared_stops, can_discover) cannot be called directly', async () => {
  await fails(as(U.amy, 'select * from public.shared_stops($1,$2)', [U.amy, U.ben]), /permission denied/);
  await fails(as(U.amy, 'select public.can_discover($1,$2)', [U.amy, U.ben]), /permission denied/);
});

await test('Pending (unapproved) members see nobody and are seen by nobody', async () => {
  assert.equal((await as(U.amy, 'select * from public.discover_feed()')).length, 0);
});
await test('Non-admins cannot approve members or create invites', async () => {
  await fails(as(U.amy, "select public.admin_set_member($1, 'approved')", [U.amy]), /admins only/);
  await fails(as(U.amy, "select public.admin_create_invite('FREEPASS1')"), /admins only/);
});
// Admin approves Amy, Ben, Cal, Dee; Eve redeems an invite.
for (const u of [U.amy, U.ben, U.cal, U.dee]) await as(U.admin, "select public.admin_set_member($1, 'approved')", [u]);
await as(U.admin, "select public.admin_create_invite('FOUNDING-ONE')");
await test('A founding invite approves the member who redeems it, once', async () => {
  assert.equal((await as(U.eve, "select public.redeem_invite('founding-one') as ok"))[0].ok, true);
  assert.equal((await as(U.dee, "select public.redeem_invite('founding-one') as ok"))[0].ok, false);
});

await test('Discover shows only shared stops, never the rest of a member\'s routing', async () => {
  const rows = await as(U.amy, 'select id, shared from public.discover_feed()');
  const ben = rows.find((r) => r.id === U.ben);
  assert.ok(ben, 'Ben should be discoverable');
  assert.equal(ben.shared.length, 1);
  assert.equal(ben.shared[0].city, 'Denver');               // shared
  assert.ok(!JSON.stringify(ben).includes('Omaha'));          // Ben's other stop is not revealed
  assert.ok(!JSON.stringify(rows).includes('Velvet Hours'));  // tour names never leave the database
});
await test('Shared cities sort first in Discover', async () => {
  const rows = await as(U.amy, 'select id, next_shared from public.discover_feed()');
  assert.ok(rows[0].next_shared !== null);
  assert.equal(rows.at(-1).id, U.eve); // Eve shares nothing with Amy
});
await test('Hide me from my own tour is enforced in the database (spelling-insensitive)', async () => {
  const rows = await as(U.amy, 'select id from public.discover_feed()');
  assert.ok(!rows.some((r) => r.id === U.cal));
  assert.equal((await as(U.amy, 'select * from public.get_profile_card($1)', [U.cal])).length, 0);
  await fails(as(U.amy, 'select public.like_member($1)', [U.cal]), /not available/);
  const cross = await as(U.amy, 'select people from public.crossroads()');
  assert.ok(!JSON.stringify(cross).includes(U.cal));
});
await test('Snoozed members disappear from Discover and Crossroads', async () => {
  await as(U.dee, 'update public.profiles set snoozed = true where id = $1', [U.dee]);
  assert.ok(!(await as(U.amy, 'select id from public.discover_feed()')).some((r) => r.id === U.dee));
  assert.ok(!JSON.stringify(await as(U.amy, 'select people from public.crossroads()')).includes(U.dee));
  await as(U.dee, 'update public.profiles set snoozed = false where id = $1', [U.dee]);
});
await test('Dating-only and crew-only members do not see each other', async () => {
  await as(U.dee, "update public.profiles set mode = 'crew' where id = $1", [U.dee]);
  await as(U.amy, "update public.profiles set mode = 'date' where id = $1", [U.amy]);
  assert.ok(!(await as(U.amy, 'select id from public.discover_feed()')).some((r) => r.id === U.dee));
  await as(U.dee, "update public.profiles set mode = 'both' where id = $1", [U.dee]);
  await as(U.amy, "update public.profiles set mode = 'both' where id = $1", [U.amy]);
});
await test('Reveal city on the day hides a far-off overlap until the day before', async () => {
  await as(U.dee, 'update public.profiles set reveal_city_on_day = true where id = $1', [U.dee]);
  const dee = (await as(U.amy, 'select id, shared from public.discover_feed()')).find((r) => r.id === U.dee);
  assert.equal(dee.shared.length, 0);
  assert.ok(!JSON.stringify(await as(U.amy, 'select people from public.crossroads()')).includes(U.dee));
  await as(U.dee, 'update public.profiles set reveal_city_on_day = false where id = $1', [U.dee]);
});

await test('Likes are private: the liked member cannot see who liked them', async () => {
  await as(U.amy, 'select public.like_member($1)', [U.ben]);
  assert.equal((await as(U.ben, 'select * from public.likes')).length, 0);
  assert.equal((await as(U.amy, 'select * from public.likes')).length, 1);
});
await test('A member cannot write likes directly (no faking a like)', () => fails(as(U.ben, 'insert into public.likes (liker_id, likee_id) values ($1,$2)', [U.cal, U.ben]), /permission denied/));
let matchId;
await test('A mutual like creates one match and notifies both members', async () => {
  matchId = (await as(U.ben, 'select public.like_member($1) as m', [U.amy]))[0].m;
  assert.ok(matchId);
  assert.equal((await as(U.amy, "select * from public.notifications where kind = 'match'")).length, 1);
  assert.equal((await as(U.ben, "select * from public.notifications where kind = 'match'")).length, 1);
  assert.equal((await as(U.amy, 'select * from public.my_matches()'))[0].other_id, U.ben);
});
await test('Matched members can message each other', async () => {
  await as(U.amy, 'insert into public.messages (match_id, body) values ($1, $2)', [matchId, 'Tacos Friday?']);
  const rows = await as(U.ben, 'select sender_id, body from public.messages where match_id = $1', [matchId]);
  assert.equal(rows.length, 1); assert.equal(rows[0].sender_id, U.amy);
});
await test('A new message notifies the other member', async () => {
  assert.equal((await as(U.ben, "select * from public.notifications where kind = 'message'")).length, 1);
});
await test('Nobody outside the match can read its messages', async () => {
  assert.equal((await as(U.eve, 'select * from public.messages')).length, 0);
  assert.equal((await as(U.cal, 'select * from public.messages where match_id = $1', [matchId])).length, 0);
});
await test('Nobody outside the match can post into it', () => fails(as(U.eve, 'insert into public.messages (match_id, body) values ($1, $2)', [matchId, 'hi']), /row-level security/));
await test('A member cannot send a message as someone else', () => fails(as(U.amy, 'insert into public.messages (match_id, sender_id, body) values ($1, $2, $3)', [matchId, U.ben, 'fake']), /permission denied/));
await test('Members cannot see other people\'s matches', async () => {
  assert.equal((await as(U.eve, 'select * from public.matches')).length, 0);
});

let planId;
await test('Plan our off day: a matched member proposes on a shared date; the other is notified', async () => {
  planId = (await as(U.amy, "select public.propose_plan($1, $2, 'afternoon', '11:00', 'coffee', 'Union Station', null) p", [matchId, day(5)]))[0].p;
  assert.ok(planId);
  const seen = await as(U.ben, 'select place, status, city_id from public.plans where match_id = $1', [matchId]);
  assert.equal(seen.length, 1); assert.equal(seen[0].place, 'Union Station'); assert.equal(seen[0].city_id, DEN);
  const n = await as(U.ben, "select count(*)::int n from public.notifications where kind = 'plan'");
  assert.equal(n[0].n, 1);
});
await test('Plans need a date both members share in the same city', () =>
  fails(as(U.amy, "select public.propose_plan($1, $2, 'evening', null, 'food', 'Somewhere', null)", [matchId, day(6)]), /no shared city/));
await test('Nobody outside the match can see or propose plans', async () => {
  assert.equal((await as(U.cal, 'select * from public.plans')).length, 0);
  await fails(as(U.cal, "select public.propose_plan($1, $2, 'evening', null, 'food', 'X spot', null)", [matchId, day(5)]), /not available/);
});
await test('Only the other member can accept; plans cannot be written directly', async () => {
  await fails(as(U.amy, "select public.respond_plan($1, 'accepted')", [planId]), /not allowed/);
  await fails(as(U.amy, "update public.plans set status = 'accepted' where id = $1", [planId]), /permission denied/);
  await fails(as(U.amy, "insert into public.plans (match_id, proposer_id, plan_date, city_id, slot, kind, place) values ($1,$2,$3,$4,'morning','coffee','x y')", [matchId, U.amy, day(5), DEN]), /permission denied/);
  await as(U.ben, "select public.respond_plan($1, 'accepted')", [planId]);
  assert.equal((await as(U.amy, 'select status from public.plans where id = $1', [planId]))[0].status, 'accepted');
});
await test('Blocking ends the match and stops all contact both ways', async () => {
  await as(U.ben, "select public.block_member($1, 'Harassment', 'test')", [U.amy]);
  await fails(as(U.amy, 'insert into public.messages (match_id, body) values ($1, $2)', [matchId, 'still there?']), /row-level security/);
  await fails(as(U.ben, 'insert into public.messages (match_id, body) values ($1, $2)', [matchId, 'bye']), /row-level security/);
  assert.equal((await as(U.amy, 'select * from public.my_matches()')).length, 0);
  assert.equal((await as(U.amy, 'select * from public.get_profile_card($1)', [U.ben])).length, 0);
  assert.ok(!(await as(U.amy, 'select id from public.discover_feed()')).some((r) => r.id === U.ben));
  await fails(as(U.amy, 'select public.like_member($1)', [U.ben]), /not available/);
});
await test('After a block, plans disappear and no new plans can be made', async () => {
  assert.equal((await as(U.amy, 'select * from public.plans')).length, 0);
  await fails(as(U.amy, "select public.propose_plan($1, $2, 'evening', null, 'food', 'Somewhere', null)", [matchId, day(5)]), /not available/);
});
await test('Blocks are private: the blocked member cannot see the block', async () => {
  assert.equal((await as(U.amy, 'select * from public.blocks')).length, 0);
  assert.equal((await as(U.ben, 'select * from public.blocks')).length, 1);
});
await test('Reports reach admins, not the reported member', async () => {
  assert.equal((await as(U.amy, 'select * from public.reports')).length, 0);
  assert.equal((await as(U.admin, 'select * from public.reports')).length, 1);
  assert.equal((await as(U.ben, 'select * from public.reports')).length, 1);
});
await test('Non-admins cannot read the member queue', async () => {
  assert.equal((await as(U.amy, 'select * from public.admin_member_queue()')).length, 0);
  assert.ok((await as(U.admin, 'select * from public.admin_member_queue()')).length >= 5);
});
await test('Deleting an account removes the member\'s data everywhere', async () => {
  await db.query('delete from auth.users where id = $1', [U.eve]);
  assert.equal((await db.query('select count(*)::int n from public.profiles where id = $1', [U.eve])).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int n from public.stops where user_id = $1', [U.eve])).rows[0].n, 0);
});

await test('A profile cannot be created without accepting the terms', async () => {
  await db.query("insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f3')");
  await fails(as('00000000-0000-4000-8000-0000000000f3', `insert into public.profiles (id, first_name, birth_date) values ('00000000-0000-4000-8000-0000000000f3', 'NoTerms', '1990-01-01')`), /terms_required/);
});
await test('Terms acceptance time is stamped by the server and cannot be set by the client', async () => {
  const r = (await db.query('select terms_version, terms_accepted_at from public.profiles where id = $1', [U.amy])).rows[0];
  assert.equal(r.terms_version, '2026-11-30'); assert.ok(r.terms_accepted_at);
  await db.query("insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000f4')");
  await fails(as('00000000-0000-4000-8000-0000000000f4', `insert into public.profiles (id, first_name, birth_date, terms_version, terms_accepted_at) values ('00000000-0000-4000-8000-0000000000f4', 'Faker', '1990-01-01', 'v1', '2000-01-01')`), /permission denied/);
});
await test('Entertainment industries are offered as role groups', async () => {
  const rows = await as(U.amy, 'select name, industry from public.role_categories');
  const inds = new Set(rows.map((r) => r.industry));
  for (const i of ['Touring and live music', 'Film and TV', 'Sports', 'Theater and touring shows', 'Other travel for work']) assert.ok(inds.has(i), i);
});

await test('A stop saved in a suburb counts as its metro (Inglewood -> Los Angeles)', async () => {
  const ing = (await db.query("select id from public.cities where name = 'Inglewood'")).rows[0].id;
  const la = (await db.query("select id from public.cities where name = 'Los Angeles'")).rows[0].id;
  await as(U.amy, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [U.amy, day(40), ing]);
  const r = (await db.query('select city_id from public.stops where user_id = $1 and stop_date = $2', [U.amy, day(40)])).rows[0];
  assert.equal(r.city_id, la);
});
await test('City search ranks featured and larger cities first, and shows the metro', async () => {
  const rows = await as(U.amy, "select * from public.search_cities('la', 5)");
  assert.equal(rows[0].name, 'Las Vegas', 'featured first');
  const ing = await as(U.amy, "select * from public.search_cities('ingle')");
  assert.equal(ing[0].metro_name, 'Los Angeles');
  assert.equal((await as(U.amy, "select * from public.search_cities('a')")).length, 0, 'needs 2+ letters');
});
await test('Place guesses pick the longest whole-word city name', async () => {
  const g = await as(U.amy, "select * from public.guess_cities(array['Some Festival Inglewood CA', 'Private Wedding France'])");
  assert.equal(g.length, 1); assert.equal(g[0].place, 'Some Festival Inglewood CA');
});
await test('Signed-out visitors cannot search cities', () => fails(as(null, "select * from public.search_cities('den')"), /permission denied/));

await test('World city loader: inserts, links suburbs to metros, is idempotent, and is service-role only', async () => {
  const want = new Set(['Long Beach', 'Oakland', 'Lagos', 'Kapolei', 'Ikeja']);
  const sample = WORLD.cities.filter((r) => want.has(r[1]) || (typeof r[9] === 'number' && WORLD.cities.some((x) => want.has(x[1]) && x[0] === r[9])));
  const sampleIds = new Set(sample.map((r) => r[0]));
  const metros = WORLD.cities.filter((r) => sample.some((x) => x[9] === r[0]) && !sampleIds.has(r[0]));
  const batch = [...sample, ...metros];
  await db.query('select public.set_featured_city_geo($1)', [JSON.stringify(WORLD.curated)]);
  const first = (await db.query('select public.import_cities($1) n', [JSON.stringify(batch)])).rows[0].n;
  const again = (await db.query('select public.import_cities($1) n', [JSON.stringify(batch)])).rows[0].n;
  assert.ok(first >= 3); assert.equal(again, 0, 'second run adds nothing');
  await db.query('select public.link_city_metros($1)', [JSON.stringify(batch.filter((r) => r[9] !== null).map((r) => [r[0], r[9]]))]);
  const lb = (await db.query(`select m.name from public.cities c join public.cities m on m.id = c.metro_id where c.name = 'Long Beach' and c.country = 'US'`)).rows[0];
  assert.equal(lb?.name, 'Los Angeles', 'Long Beach counts as Los Angeles');
  const oak = (await db.query(`select m.name from public.cities c join public.cities m on m.id = c.metro_id where c.name = 'Oakland'`)).rows[0];
  assert.equal(oak?.name, 'San Francisco');
  const la = (await db.query(`select lat, geonameid from public.cities where name = 'Los Angeles'`)).rows[0];
  assert.ok(la.lat > 33 && la.lat < 35 && la.geonameid, 'featured city got coordinates');
  await fails(as(U.amy, 'select public.import_cities($1)', ['[]']), /permission denied/);
});

// Fresh pair for mute and unmatch.
const G = '00000000-0000-4000-8000-0000000000a7', H = '00000000-0000-4000-8000-0000000000a8';
await db.query('insert into auth.users (id) values ($1), ($2)', [G, H]);
await mk(G, 'Gia'); await mk(H, 'Hal');
await db.query("update public.profiles set status = 'approved' where id in ($1, $2)", [G, H]);
await as(G, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [G, day(12), CHI]);
await as(H, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [H, day(12), CHI]);
await as(G, 'select public.like_member($1)', [H]);
const gh = (await as(H, 'select public.like_member($1) m', [G]))[0].m;
await test('Muting a chat: new messages arrive already read for the person who muted', async () => {
  assert.ok(gh);
  await as(H, 'insert into public.match_mutes (match_id) values ($1)', [gh]);
  await as(H, 'select public.mark_match_read($1)', [gh]);
  await as(G, 'insert into public.messages (match_id, body) values ($1, $2)', [gh, 'hey']);
  const unread = await as(H, "select count(*)::int n from public.notifications where match_id = $1 and kind = 'message' and read_at is null", [gh]);
  assert.equal(unread[0].n, 0);
  await fails(as(U.cal, 'insert into public.match_mutes (match_id) values ($1)', [gh]), /row-level security/);
  assert.equal((await as(G, 'select * from public.match_mutes')).length, 0, 'mutes are private');
});
await test('Unmatching ends the chat for both and neither sees the other in Discover again', async () => {
  await fails(as(U.cal, 'select public.unmatch($1)', [gh]), /not available/);
  await as(G, 'select public.unmatch($1)', [gh]);
  assert.equal((await as(H, 'select * from public.my_matches()')).length, 0);
  await fails(as(H, 'insert into public.messages (match_id, body) values ($1, $2)', [gh, 'still?']), /row-level security/);
  assert.ok(!(await as(H, 'select id from public.discover_feed()')).some((r) => r.id === G));
  assert.ok(!(await as(G, 'select id from public.discover_feed()')).some((r) => r.id === H));
});
await test('After an unmatch, the other person can still read the chat and report for 30 days', async () => {
  const hs = await as(H, 'select * from public.ended_matches()');
  assert.equal(hs.length, 1); assert.equal(hs[0].other_id, G); assert.equal(hs[0].first_name, 'Gia');
  assert.deepEqual(Object.keys(hs[0]).sort(), ['ended_at', 'first_name', 'match_id', 'other_id', 'reported'], 'no photo or schedule');
  assert.equal((await as(G, 'select * from public.ended_matches()')).length, 0, 'the person who unmatched does not see it');
  assert.equal((await as(U.cal, 'select * from public.ended_matches()')).length, 0, 'outsiders see nothing');
  assert.ok((await as(H, 'select body from public.messages where match_id = $1', [gh])).some((m) => m.body === 'hey'), 'messages kept');
  await as(H, "select public.block_member($1, 'Harassment or abuse', 'after unmatch')", [G]);
  assert.equal((await as(H, 'select reason from public.reports where reported_id = $1', [G]))[0].reason, 'Harassment or abuse');
  assert.equal((await as(H, 'select * from public.ended_matches()')).length, 0, 'gone once reported and blocked');
  await fails(as(null, 'select * from public.ended_matches()'), /permission denied/);
});
await test('Ended chats drop off after 30 days, and a block by the other person looks the same as an unmatch', async () => {
  const J = '00000000-0000-4000-8000-0000000000a9', K = '00000000-0000-4000-8000-0000000000aa';
  await db.query('insert into auth.users (id) values ($1), ($2)', [J, K]);
  await mk(J, 'Jo'); await mk(K, 'Kai');
  await db.query("update public.profiles set status = 'approved' where id in ($1, $2)", [J, K]);
  await as(J, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [J, day(14), CHI]);
  await as(K, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [K, day(14), CHI]);
  await as(J, 'select public.like_member($1)', [K]);
  const jk = (await as(K, 'select public.like_member($1) m', [J]))[0].m;
  await as(J, 'select public.block_member($1)', [K]);
  assert.equal((await as(K, 'select match_id from public.ended_matches()'))[0].match_id, jk);
  await db.query("update public.matches set ended_at = now() - interval '31 days' where id = $1", [jk]);
  assert.equal((await as(K, 'select * from public.ended_matches()')).length, 0);
});

await test('Push devices are private to each member and register through a checked function', async () => {
  await as(U.amy, "select public.register_push('https://push.example/amy1', 'k', 'a', 'test')");
  assert.equal((await as(U.amy, 'select * from public.push_subscriptions')).length, 1);
  assert.equal((await as(U.cal, 'select * from public.push_subscriptions')).length, 0);
  await fails(as(U.cal, "insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://x/y', 'k', 'a')", [U.amy]), /permission denied/);
  await fails(as(null, "select public.register_push('https://x/z', 'k', 'a')"), /permission denied/);
  // same device signs in as someone else: it moves to the new account
  await as(U.cal, "select public.register_push('https://push.example/amy1', 'k2', 'a2')");
  assert.equal((await as(U.amy, 'select * from public.push_subscriptions')).length, 0);
});
await test('New unread notifications ask the app to push; muted chats do not', async () => {
  await db.query('delete from net.calls');
  const before = (await db.query('select count(*)::int n from net.calls')).rows[0].n;
  await db.query("insert into public.notifications (user_id, kind) values ($1, 'approved')", [U.cal]);
  await db.query("insert into public.notifications (user_id, kind, read_at) values ($1, 'message', now())", [U.cal]);
  const calls = (await db.query('select url, body from net.calls')).rows;
  assert.equal(calls.length - before, 1);
  assert.match(calls[0].url, /\/api\/push\/dispatch$/);
  assert.ok(calls[0].body.id);
});

// ---------------------------------------------------------------- Crossroads home + alerts
await db.exec(readFileSync(new URL('../../supabase/migrations/20261130000900_crossroads_home.sql', import.meta.url), 'utf8'));
// Safety tools build on Crossroads' notification kinds, so they load right after it.
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201000900_safety_admin.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261201001100_one_visibility_rule.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261202000100_meet_checkins.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261202000200_banned_emails.sql', import.meta.url), 'utf8'));
// Pilot tools (invites, dashboard) and the waitlist, in migration order, so the gate and the sweeps see them too.
await db.exec(readFileSync(new URL('../../supabase/migrations/20261209000100_pilot_invites_dashboard.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261210000250_waitlist.sql', import.meta.url), 'utf8'));
// Phone push tokens (A4). Loaded before the gate, in the same order as the real migrations, so the gate wraps it.
await db.exec(readFileSync(new URL('../../supabase/migrations/20261210000100_device_push_tokens.sql', import.meta.url), 'utf8'));
// Private access gate: from here on every test runs with the gate switched on.
await db.exec(readFileSync(new URL('../../supabase/migrations/20261210000300_private_access_gate.sql', import.meta.url), 'utf8'));
await db.exec(`insert into public.app_access (email, note) select lower(btrim(email)), 'test team' from auth.users where email not like '%@outsider.test' on conflict do nothing;
  create function auth.team_access() returns trigger language plpgsql security definer as
    $$ begin if new.email not like '%@outsider.test' then insert into public.app_access (email, note) values (lower(btrim(new.email)), 'test team') on conflict do nothing; end if; return new; end $$;
  create trigger team_access after insert on auth.users for each row execute function auth.team_access();`);
await db.exec(readFileSync(new URL('../../supabase/migrations/20261210000400_security_alerts.sql', import.meta.url), 'utf8'));
// Membership lifecycle. Test setup may set statuses directly (as migrations may); the lifecycle tests switch this off.
await db.exec("set offday.allow_any_status = 'on'");
await db.exec(readFileSync(new URL('../../supabase/migrations/20261210000500_membership_states.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261210000510_membership_lifecycle.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261211000100_plan_suggest_time.sql', import.meta.url), 'utf8'));
const P = '00000000-0000-4000-8000-00000000c0f1', Q = '00000000-0000-4000-8000-00000000c0f2',
      R = '00000000-0000-4000-8000-00000000c0f3', S = '00000000-0000-4000-8000-00000000c0f4';
await db.query('insert into auth.users (id) values ($1), ($2), ($3), ($4)', [P, Q, R, S]);
await mk(P, 'Pia'); await mk(Q, 'Quin'); await mk(R, 'Rae', "tour_name='North Loop'"); await mk(S, 'Sol', "tour_name='north loop'");
await db.query("update public.profiles set status = 'approved' where id in ($1, $2, $3, $4)", [P, Q, R, S]);
await db.query("update public.profiles set hide_from_own_tour = true, home_city_id = $2 where id = $1", [R, OMA]);
const OFFP = [P, day(30), OMA, 'off'];
await as(P, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1,$2,$3,$4), ($1,$5,$6,$7)', [...OFFP, day(31), KC, 'show']);
const crossAlerts = (u) => as(u, "select about_date::text d, about_city c from public.notifications where kind = 'crossroad' and read_at is null");

await test('Crossroads alert: someone new on your date notifies you once, not the uploader', async () => {
  await as(Q, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1,$2,$3,$4), ($1,$5,$6,$7)', [Q, day(30), OMA, 'off', day(31), KC, 'show']);
  const a = await crossAlerts(P);
  assert.equal(a.length, 1, 'one alert even though two dates overlap');
  assert.equal(a[0].d, day(30)); assert.equal(a[0].c, OMA);
  assert.equal((await crossAlerts(Q)).length, 0, 'the uploader is not alerted');
});
await test('Crossroads alert: no second alert while the first is unread; opening Crossroads clears it', async () => {
  await as(R, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [R, day(30), OMA]);
  assert.equal((await crossAlerts(P)).length, 1);
  await as(P, 'select public.mark_crossroads_read()');
  assert.equal((await crossAlerts(P)).length, 0);
});
await test('Crossroads alert: re-saving the same stop does not alert; moving it to a shared city does', async () => {
  await as(Q, "update public.stops set day_type = 'off' where user_id = $1 and stop_date = $2", [Q, day(31)]);
  assert.equal((await crossAlerts(P)).length, 0, 'same city, same date: nothing new');
  await as(Q, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [Q, day(32), DEN]);
  await as(P, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [P, day(32), CHI]);
  await as(P, 'select public.mark_crossroads_read()');
  await as(Q, 'update public.stops set city_id = $3 where user_id = $1 and stop_date = $2', [Q, day(32), CHI]);
  assert.equal((await crossAlerts(P)).length, 1);
  await as(P, 'select public.mark_crossroads_read()');
});
await test('Crossroads alert: hidden-from-tour and blocked members are never alerted', async () => {
  await as(S, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [S, day(30), OMA]);
  assert.equal((await crossAlerts(R)).length, 0, 'same tour, hide on');
  await as(S, "select public.block_member($1, 'Harassment', 'test')", [Q]);
  await as(Q, 'select public.mark_crossroads_read()');
  await as(S, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [S, day(31), KC]);
  assert.ok(!(await crossAlerts(Q)).some((r) => r.d === day(31)), 'blocked member is not told');
});
await test('Crossroads alert functions cannot be called by members or visitors', async () => {
  await fails(as(P, "select public.notify_new_crossroads('[]'::jsonb)"), /permission denied/);
  await fails(as(null, 'select public.mark_crossroads_read()'), /permission denied/);
  await fails(as(null, 'select * from public.crossroads()'), /permission denied/);
});
await test('Crossroads feed: both-off first, crossing counts, local flag, nothing beyond shared stops', async () => {
  const rows = await as(P, 'select stop_date::text d, city_name, my_day, people from public.crossroads()');
  const oma = rows.find((r) => r.d === day(30));
  const ids = oma.people.map((x) => x.id);
  assert.equal(ids[0], Q, 'Quin is also off: listed first');
  assert.equal(oma.people[0].tier, 0);
  assert.equal(oma.people[0].crossings, 3, 'Pia and Quin share three dates');
  const rae = oma.people.find((x) => x.id === R);
  assert.equal(rae.is_local, true, 'Rae lives in Omaha');
  assert.equal(rae.crossings, 1);
  assert.ok(!JSON.stringify(rows).includes('tour_name') && !JSON.stringify(rows).includes('birth_date'));
});

// ---------------------------------------------------------------- rate limits
await test('Rate limit: 20 messages a minute, then a friendly refusal', async () => {
  const [a, b] = ['00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000d8'];
  await db.query('insert into auth.users (id) values ($1), ($2)', [a, b]);
  await mk(a, 'Ana'); await mk(b, 'Bo');
  await db.query("update public.profiles set status = 'approved' where id in ($1, $2)", [a, b]);
  await as(a, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [a, day(50), CHI]);
  await as(b, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [b, day(50), CHI]);
  await as(a, 'select public.like_member($1)', [b]);
  const mid = (await as(b, 'select public.like_member($1) m', [a]))[0].m;
  for (let i = 0; i < 20; i++) await as(a, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, 'hi ' + i]);
  await fails(as(a, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, 'one too many']), /rate_limited: You're sending messages very fast/);
  await as(b, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, 'the other person can still reply']);
  await db.query("update public.messages set created_at = now() - interval '2 minutes' where sender_id = $1", [a]);
  await as(a, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, 'after a minute']);
});
await test('Rate limit: 200 likes a day', async () => {
  const a = '00000000-0000-4000-8000-0000000000d7';
  const others = (await db.query('select id from public.profiles where id <> $1 limit 3', [a])).rows.map((r) => r.id);
  await db.query('delete from public.likes where liker_id = $1', [a]); // start from zero today
  // fill today's count directly (as the server) to 199 likes of placeholder members, then the app call is the 200th and 201st
  await db.query("alter table public.likes disable trigger user");
  for (let i = 0; i < 199; i++) {
    const id = `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`;
    await db.query('insert into auth.users (id) values ($1) on conflict do nothing', [id]);
    await db.query("insert into public.profiles (id, first_name, birth_date, mode, terms_version) values ($1, 'Filler', '1990-01-01', 'both', '2026-11-30') on conflict do nothing", [id]);
    await db.query('insert into public.likes (liker_id, likee_id) values ($1, $2) on conflict do nothing', [a, id]);
  }
  await db.query("alter table public.likes enable trigger user");
  await db.query('insert into public.likes (liker_id, likee_id) values ($1, $2)', [a, others[0]]); // 200th
  await fails(db.query('insert into public.likes (liker_id, likee_id) values ($1, $2)', [a, others[1]]), /rate_limited: You've liked a lot of people today/);
  await db.query("update public.likes set created_at = now() - interval '25 hours' where liker_id = $1", [a]);
  await db.query('insert into public.likes (liker_id, likee_id) values ($1, $2)', [a, others[1]]);
  await db.query("delete from public.likes where liker_id = $1", [a]);
  await db.query("delete from public.profiles where first_name = 'Filler'");
});
await test('Rate limit: 10 reports a day, but blocking always still works', async () => {
  const a = '00000000-0000-4000-8000-0000000000d7';
  const targets = (await db.query("select id from public.profiles where id <> $1 and first_name <> 'Filler' limit 12", [a])).rows.map((r) => r.id);
  for (const t of targets.slice(0, 10)) await as(a, "select public.block_member($1, 'Spam or scam', 'x')", [t]);
  await fails(as(a, "insert into public.reports (reporter_id, reported_id, reason) values ($1, $2, 'x')", [a, targets[10]]), /rate_limited|permission denied/);
  await as(a, "select public.block_member($1, 'Spam or scam', 'x')", [targets[11]]);
  assert.equal((await as(a, 'select count(*)::int n from public.blocks where blocked_id = $1', [targets[11]]))[0].n, 1, 'the 11th block went through');
  assert.equal((await as(a, 'select count(*)::int n from public.reports'))[0].n, 10, 'only 10 reports kept');
  await db.query('delete from public.blocks where blocker_id = $1', [a]);
  await db.query('delete from public.reports where reporter_id = $1', [a]);
});
await test('Rate limit function cannot be called directly', async () => {
  await fails(as('00000000-0000-4000-8000-0000000000d7', 'select public.enforce_rate_limits()'), /permission denied|trigger functions/);
});

// ---------------------------------------------------------------- content filter
await test('Content filter: slurs and threats are refused in messages, even disguised', async () => {
  const [a, b] = ['00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000d8'];
  await db.query("update public.messages set created_at = now() - interval '2 days' where sender_id in ($1, $2)", [a, b]);
  const mid = (await db.query('select id from public.matches where user_a = least($1::uuid, $2::uuid) and user_b = greatest($1::uuid, $2::uuid)', [a, b])).rows[0].id;
  for (const bad of ['you n1gg3r', 'F.A.G', 'just kys', "I'll kill you", 'i know where you live', 'what a RETARD']) {
    await fails(as(a, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, bad]), /content_blocked/);
  }
});
await test('Content filter: ordinary words that contain a blocked word still go through', async () => {
  const [a, b] = ['00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000d8'];
  const mid = (await db.query('select id from public.matches where user_a = least($1::uuid, $2::uuid) and user_b = greatest($1::uuid, $2::uuid)', [a, b])).rows[0].id;
  for (const ok of ['Love spicy food', 'the fire retardant on the set', 'Grassroots tour, classic venue', "I'm killing it tonight", 'Pasta e fagioli?',
                    'Call me 310-555-0199', 'skill you picked up on the road', 'Tokyo 2015 - 2024']) {
    await as(a, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, ok]);
  }
  await db.query("update public.messages set created_at = now() - interval '2 days' where sender_id = $1", [a]);
});
await test('Content filter: profiles cannot carry slurs, phone numbers, emails, payment handles or Telegram', async () => {
  const a = '00000000-0000-4000-8000-0000000000d7';
  for (const bio of ['Text me 310 555 0199', 'hit me up: ana@example.com', 'cashapp $anaroad', 'Add me on Telegram', 'whatsapp only', 'no fags']) {
    await fails(as(a, 'update public.profiles set bio = $2 where id = $1', [a, bio]), /content_blocked/);
  }
  await as(a, "update public.profiles set bio = 'Touring since 2015 - 2024. Lighting nerd, spicy food, 3 dogs.' where id = $1", [a]);
  await fails(as(a, "update public.profiles set company = 'Telegram me' where id = $1", [a]), /content_blocked/);
});
await test('Content filter: off-day plan notes are filtered too, and the term list is server-only', async () => {
  await fails(as('00000000-0000-4000-8000-0000000000d7', 'select * from public.blocked_terms'), /permission denied/);
  await fails(as('00000000-0000-4000-8000-0000000000d7', "select public.blocked_term_in('x')"), /permission denied/);
  const [a, b] = ['00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000d8'];
  const mid = (await db.query('select id from public.matches where user_a = least($1::uuid, $2::uuid) and user_b = greatest($1::uuid, $2::uuid)', [a, b])).rows[0].id;
  await fails(as(a, "select public.propose_plan($1, $2, 'evening', null, 'drinks', 'Bar', 'kys')", [mid, day(50)]), /content_blocked/);
  await as(a, "select public.propose_plan($1, $2, 'evening', null, 'drinks', 'Spicy taco bar', 'see you there')", [mid, day(50)]);
});

// ---------------------------------------------------------------- data retention
await test('Nightly purge removes old dates, old notifications and year-old ended chats, but keeps chats under an open report', async () => {
  const [a, b] = ['00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000d8'];
  await db.query("alter table public.stops disable trigger user");
  await db.query('insert into public.stops (user_id, stop_date, city_id) values ($1, current_date - 45, $2), ($1, current_date - 5, $2)', [a, CHI]);
  await db.query("alter table public.stops enable trigger user");
  await db.query("insert into public.notifications (user_id, kind, read_at, created_at) values ($1, 'approved', now() - interval '100 days', now() - interval '100 days'), ($1, 'approved', null, now() - interval '10 days')", [a]);
  const mid = (await db.query('select id from public.matches where user_a = least($1::uuid, $2::uuid) and user_b = greatest($1::uuid, $2::uuid)', [a, b])).rows[0].id;
  await db.query("update public.matches set ended_at = now() - interval '400 days' where id = $1", [mid]);
  const rep = (await db.query("insert into public.reports (reporter_id, reported_id, reason) values ($1, $2, 'test') returning id", [b, a])).rows[0].id;
  await db.query('select public.purge_old_data()');
  assert.equal((await db.query('select count(*)::int n from public.matches where id = $1', [mid])).rows[0].n, 1, 'kept while a report is open');
  await db.query("update public.reports set status = 'dismissed' where id = $1", [rep]);
  const out = (await db.query('select public.purge_old_data() r')).rows[0].r;
  assert.equal((await db.query('select count(*)::int n from public.matches where id = $1', [mid])).rows[0].n, 0, 'year-old ended chat removed');
  assert.equal((await db.query('select count(*)::int n from public.messages where match_id = $1', [mid])).rows[0].n, 0, 'its messages went with it');
  assert.equal((await db.query('select count(*)::int n from public.stops where user_id = $1 and stop_date = current_date - 45', [a])).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int n from public.stops where user_id = $1 and stop_date = current_date - 5', [a])).rows[0].n, 1, 'recent past dates kept');
  assert.equal((await db.query("select count(*)::int n from public.notifications where user_id = $1 and created_at < now() - interval '99 days'", [a])).rows[0].n, 0);
  assert.equal((await db.query("select count(*)::int n from public.notifications where user_id = $1 and read_at is null and created_at > now() - interval '11 days'", [a])).rows[0].n >= 1, true);
  assert.equal((await db.query('select count(*)::int n from public.reports where id = $1', [rep])).rows[0].n, 1, 'reports are kept');
  assert.equal(typeof out.stops, 'number');
  await fails(as(a, 'select public.purge_old_data()'), /permission denied/);
});

// ---------------------------------------------------------------- blocked list
await test('Blocked list shows only your own blocks, and unblocking makes them visible again', async () => {
  const [a, b] = ['00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000d8'];
  await db.query('delete from public.passes where user_id in ($1, $2)', [a, b]);
  await as(a, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3) on conflict do nothing', [a, day(60), CHI]);
  await as(b, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3) on conflict do nothing', [b, day(60), CHI]);
  await as(a, 'select public.block_member($1)', [b]);
  const mine = await as(a, 'select * from public.my_blocks()');
  assert.equal(mine.length, 1); assert.equal(mine[0].first_name, 'Bo');
  assert.deepEqual(Object.keys(mine[0]).sort(), ['blocked_at', 'blocked_id', 'first_name']);
  assert.equal((await as(b, 'select * from public.my_blocks()')).length, 0, 'the blocked person sees nothing');
  assert.ok(!(await as(b, 'select id from public.discover_feed()')).some((r) => r.id === a));
  await as(a, 'select public.unblock_member($1)', [b]);
  assert.equal((await as(a, 'select * from public.my_blocks()')).length, 0);
  assert.ok((await as(b, 'select id from public.discover_feed()')).some((r) => r.id === a), 'visible again after unblock');
  await fails(as(null, 'select * from public.my_blocks()'), /permission denied/);
});

// ---------------------------------------------------------------- wording
await test('No role name says "crew", and the three renamed roles keep their ids', async () => {
  const rows = (await db.query('select id, name from public.role_categories')).rows;
  assert.deepEqual(rows.filter((r) => /crew/i.test(r.name)).map((r) => r.name), []);
  for (const n of ['Film and TV production', 'Festival production', 'Pilots and flight attendants']) assert.ok(rows.some((r) => r.name === n), n);
});
await test('The test backend\'s order (every migration, then the seed) gives the same roles as production', async () => {
  // supabase start / db reset runs the seed after all migrations; this file replays production's order instead.
  // Running the seed's role part again now is that order for role_categories.
  const q = 'select name, industry, sort from public.role_categories order by name';
  const before = (await db.query(q)).rows;
  const seed = readFileSync(new URL('../../supabase/seed.sql', import.meta.url), 'utf8');
  await db.exec(seed.slice(seed.indexOf('insert into public.role_categories')));
  const after = (await db.query(q)).rows;
  assert.deepEqual(after.filter((r) => /crew|traveling career/i.test(r.name)).map((r) => r.name), [], 'no retired role names on the test backend');
  assert.deepEqual(after, before, 'same names, industries and order as production');
});
await test('The test backend\'s order: a city the seed adds after the migrations is featured and searchable, as in production', async () => {
  // On the test backend the seed's cities arrive after 20261130000500, which featured the hand-added ones.
  const seed = readFileSync(new URL('../../supabase/seed.sql', import.meta.url), 'utf8');
  const id = (await db.query("insert into public.cities (name, region, country, timezone) values ('Seedville', 'ZZ', 'US', 'America/Denver') returning id")).rows[0].id;
  try {
    await db.exec(seed.slice(seed.lastIndexOf('do $$')));
    const c = (await db.query('select featured, ascii_name from public.cities where id = $1', [id])).rows[0];
    assert.equal(c.featured, true, 'featured, so the schedule reader loads it');
    assert.equal(c.ascii_name, 'Seedville', 'ascii_name, so guess_cities can place it');
    const imported = (await db.query("select count(*)::int n from public.cities where geonameid is not null and featured and ascii_name is null")).rows[0].n;
    assert.equal(imported, 0);
  } finally { await db.query('delete from public.cities where id = $1', [id]); }
});


// ---------------------------------------------------------------- "Did you meet?" check-in
const X = '00000000-0000-4000-8000-00000000c4e1', Y = '00000000-0000-4000-8000-00000000c4e2';
await db.query('insert into auth.users (id) values ($1), ($2)', [X, Y]);
await mk(X, 'Xan'); await mk(Y, 'Yara');
await db.query("update public.profiles set status = 'approved' where id in ($1, $2)", [X, Y]);
await as(X, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [X, day(16), DEN]);
await as(Y, 'insert into public.stops (user_id, stop_date, city_id) values ($1, $2, $3)', [Y, day(16), DEN]);
await as(X, 'select public.like_member($1)', [Y]);
const xy = (await as(Y, 'select public.like_member($1) m', [X]))[0].m;
const mkPlan = async (status, offsetDays) => (await db.query(
  `insert into public.plans (match_id, proposer_id, plan_date, city_id, slot, kind, place, status)
   values ($1, $2, (now() at time zone 'America/Denver')::date + $4::int, $3, 'evening', 'drinks', 'Some Bar', $5) returning id`,
  [xy, X, DEN, offsetDays, status])).rows[0].id;
const pastPlan = await mkPlan('accepted', -1), futurePlan = await mkPlan('accepted', 3), openPlan = await mkPlan('proposed', -1);
const silentPlan = await mkPlan('accepted', -5);  // nobody answers this one (and it's past the 3-day catch-up)
const checkins = (u) => as(u, "select match_id from public.notifications where kind = 'checkin' and read_at is null");

await test('Check-in: the day after an accepted plan, both people are asked once', async () => {
  assert.equal((await db.query('select public.queue_meet_checkins(true) n')).rows[0].n, 2);
  assert.equal((await db.query('select public.queue_meet_checkins(true) n')).rows[0].n, 0, 'not asked twice');
  assert.equal((await checkins(X)).length, 1); assert.equal((await checkins(Y)).length, 1);
  await fails(as(X, 'select public.queue_meet_checkins()'), /permission denied/);
});
await test('Check-in: only the two people can answer, only for accepted plans that have happened', async () => {
  await fails(as(U.amy, 'select public.answer_meet_checkin($1, true)', [pastPlan]), /not allowed/);
  await fails(as(X, 'select public.answer_meet_checkin($1, true)', [futurePlan]), /not yet/);
  await fails(as(X, 'select public.answer_meet_checkin($1, true)', [openPlan]), /only accepted/);
  await fails(as(X, "insert into public.meet_checkins (plan_id, user_id, plan_date, city_id, met) values ($1, $2, current_date, $3, true)", [pastPlan, X, DEN]), /permission denied/);
});
await test('Check-in: an answer is private, can be changed, and clears the question', async () => {
  await as(X, 'select public.answer_meet_checkin($1, false)', [pastPlan]);
  await as(X, 'select public.answer_meet_checkin($1, true)', [pastPlan]);
  assert.deepEqual((await as(X, 'select met from public.meet_checkins')).map((r) => r.met), [true]);
  assert.equal((await as(Y, 'select * from public.meet_checkins')).length, 0, 'the other person cannot see it');
  assert.equal((await checkins(X)).length, 0, 'question marked answered');
  assert.equal((await checkins(Y)).length, 1, 'still open for the other person');
});
await test('Pilot numbers: admins see totals only; members are refused', async () => {
  await fails(as(X, 'select public.admin_pilot_stats()'), /admins only/);
  let st = (await as(U.admin, 'select public.admin_pilot_stats() s'))[0].s;
  assert.equal(st.accepted_plans, 2, 'only accepted plans whose date has passed');
  assert.equal(st.one_answer_yes, 1); assert.equal(st.both_yes, 0);
  assert.equal(st.no_answers, 1, 'unanswered plan counted as no answer');
  assert.equal(st.both_no + st.one_answer_no + st.one_yes_one_no, 0, 'unanswered is never counted as did not meet');
  await as(Y, 'select public.answer_meet_checkin($1, false)', [pastPlan]);
  st = (await as(U.admin, 'select public.admin_pilot_stats() s'))[0].s;
  assert.equal(st.one_yes_one_no, 1, 'answers are independent'); assert.equal(st.one_answer_yes, 0);
  await as(Y, 'select public.answer_meet_checkin($1, true)', [pastPlan]);
  st = (await as(U.admin, 'select public.admin_pilot_stats() s'))[0].s;
  assert.equal(st.both_yes, 1); assert.equal(st.one_yes_one_no, 0);
  assert.equal(st.days, 30); assert.equal((await as(U.admin, 'select public.admin_pilot_stats(365) s'))[0].s.days, 30, 'capped at 30 days');
  void silentPlan;
  assert.ok(!JSON.stringify(st).includes(X) && !JSON.stringify(st).includes('Xan'), 'no ids or names');
});

// ---------------------------------------------------------------- check-in review (Dec 9)
{
  const MUM = (await db.query("insert into public.cities (name, region, country, timezone, ascii_name, population) values ('Mumbai', null, 'IN', 'Asia/Kolkata', 'Mumbai', 12000000) returning id")).rows[0].id;
  const LAG = await city('Lagos');
  const plan = async (match, by, date, cityId, status = 'accepted') => (await db.query(
    `insert into public.plans (match_id, proposer_id, plan_date, city_id, slot, kind, place, status)
     values ($1, $2, $3::date, $4, 'evening', 'drinks', 'Some Bar', $5) returning id`, [match, by, date, cityId, status])).rows[0].id;
  const asked = async (u, p) => (await db.query("select count(*)::int n from public.notifications where kind = 'checkin' and user_id = $1 and about_plan = $2", [u, p])).rows[0].n;
  const run = async (at) => (await db.query('select public.queue_meet_checkins(false, $1::timestamptz) n', [at])).rows[0].n;

  await test('Check-in: two accepted plans in one match on the same date each get their own question, and answering one leaves the other', async () => {
    const a = await plan(xy, X, '2027-02-01', DEN), b = await plan(xy, Y, '2027-02-01', DEN);
    await run('2027-02-02 18:07+00');  // 11:07 in Denver
    for (const u of [X, Y]) { assert.equal(await asked(u, a), 1); assert.equal(await asked(u, b), 1); }
    await db.query("update public.plans set plan_date = (now() at time zone 'America/Denver')::date - 1 where id in ($1, $2)", [a, b]);
    await as(X, 'select public.answer_meet_checkin($1, true)', [a]);
    const open = (await db.query("select about_plan from public.notifications where kind = 'checkin' and user_id = $1 and read_at is null and about_plan in ($2, $3)", [X, a, b])).rows.map((r) => r.about_plan);
    assert.deepEqual(open, [b], 'only the answered plan is cleared');
    await as(Y, 'select public.mark_match_read($1)', [xy]);
    assert.equal((await db.query("select count(*)::int n from public.notifications where kind = 'checkin' and user_id = $1 and read_at is null and about_plan in ($2, $3)", [Y, a, b])).rows[0].n, 2,
      'opening the chat leaves check-in questions until they are answered');
    await db.query('delete from public.plans where id in ($1, $2)', [a, b]);
  });
  await test('Check-in: an open “Did you meet?” never makes a chat unread, even after the 14 days to answer it (iPhone QA #21)', async () => {
    const { unreadChats } = await import('../../lib/unread.ts');
    const p = await plan(xy, X, '2027-02-20', DEN);
    await run('2027-02-21 18:07+00');
    assert.equal(await asked(Y, p), 1, 'Yara is asked');
    await as(Y, 'select public.mark_match_read($1)', [xy]);                       // she opens the chat
    await as(Y, 'insert into public.messages (match_id, body) values ($1, $2)', [xy, 'Great to meet you!']);
    const row = (await as(Y, 'select unread, last_from_me from public.my_matches() where match_id = $1', [xy]))[0];
    assert.equal(row.last_from_me, true, 'her own message is the last one');
    // The database keeps the question unread until it's answered (on purpose), and my_matches counts it: this is
    // the dot she saw. The app and website take the dot and the badge from lib/unread instead.
    assert.equal(row.unread, true, 'my_matches still reports the open question');
    const notes = await as(Y, 'select match_id, kind from public.notifications where read_at is null and match_id is not null');
    assert.ok(notes.some((n) => n.kind === 'checkin' && n.match_id === xy), 'the question stays open');
    assert.equal(unreadChats(notes).has(xy), false, 'no dot and no badge for that chat');
    // A message from Xan still makes it unread.
    await as(X, 'insert into public.messages (match_id, body) values ($1, $2)', [xy, 'You too']);
    const after = await as(Y, 'select match_id, kind from public.notifications where read_at is null and match_id is not null');
    assert.equal(unreadChats(after).has(xy), true, 'a new message from Xan is a dot again');
    await as(Y, 'select public.mark_match_read($1)', [xy]);
    await db.query('delete from public.plans where id = $1', [p]);
  });
  await test('Check-in: the hourly job is idempotent; running it again, or inserting a duplicate, never makes a second question', async () => {
    const p = await plan(xy, X, '2027-02-10', DEN);
    for (let i = 0; i < 3; i++) await run('2027-02-11 18:07+00');
    await db.query('select public.queue_meet_checkins(true, $1::timestamptz)', ['2027-02-11 23:07+00']);
    assert.equal(await asked(X, p), 1); assert.equal(await asked(Y, p), 1);
    await fails(db.query("insert into public.notifications (user_id, kind, match_id, about_plan) values ($1, 'checkin', $2, $3)", [X, xy, p]), /duplicate key/);
    await db.query('delete from public.plans where id = $1', [p]);
  });
  await test('Check-in: 10am local in each city, through daylight-saving changes and half-hour time zones, with catch-up for 3 days', async () => {
    const den = await plan(xy, X, '2027-03-13', DEN), lag = await plan(xy, X, '2027-03-13', LAG), mum = await plan(xy, X, '2027-03-13', MUM);
    // US clocks spring forward on Mar 14, 2027: Denver is UTC-6 from 2am that day.
    await run('2027-03-14 15:07+00');  // Denver 09:07 MDT, Lagos 16:07, Mumbai 20:37
    assert.equal(await asked(X, den), 0, 'Denver: not before 10am, even on the change day');
    assert.equal(await asked(X, lag), 1); assert.equal(await asked(X, mum), 1);
    await run('2027-03-14 16:07+00');  // Denver 10:07 MDT
    assert.equal(await asked(X, den), 1, 'Denver: asked at 10am local after the change');
    const fall = await plan(xy, X, '2027-11-06', DEN);  // clocks fall back Nov 7: Denver is UTC-7
    await run('2027-11-07 16:07+00'); assert.equal(await asked(X, fall), 0, '09:07 MST');
    await run('2027-11-08 05:07+00'); assert.equal(await asked(X, fall), 1, 'a missed 10am run is caught up the same evening (22:07 MST)');
    const ind = await plan(xy, X, '2027-05-01', MUM);
    await run('2027-05-02 04:07+00'); assert.equal(await asked(X, ind), 0, 'Mumbai 09:37');
    await run('2027-05-02 05:07+00'); assert.equal(await asked(X, ind), 1, 'Mumbai 10:37');
    const late = await plan(xy, X, '2027-05-01', MUM);
    await run('2027-05-03 01:07+00'); assert.equal(await asked(X, late), 1, 'missed runs: a plan two days old is caught up, even before 10am');
    const old = await plan(xy, X, '2027-04-27', MUM);
    await run('2027-05-03 05:07+00'); assert.equal(await asked(X, old), 0, 'more than 3 days old: left to the plan card');
    await db.query('delete from public.plans where id = any($1::uuid[])', [[den, lag, mum, fall, ind, late, old]]);
  });
  await test('Check-in: nobody is asked across a block, after an unmatch, or while not approved or on a safety hold', async () => {
    const ids = ['00000000-0000-4000-8000-0000000007a1', '00000000-0000-4000-8000-0000000007a2', '00000000-0000-4000-8000-0000000007a3',
                 '00000000-0000-4000-8000-0000000007a4', '00000000-0000-4000-8000-0000000007a5', '00000000-0000-4000-8000-0000000007a6'];
    for (const [i, id] of ids.entries()) { await db.query('insert into auth.users (id) values ($1)', [id]); await mk(id, 'Chk' + i); }
    await db.query("update public.profiles set status = 'approved' where id = any($1::uuid[])", [ids]);
    const pair = async (a, b) => (await db.query('insert into public.matches (user_a, user_b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid)) returning id', [a, b])).rows[0].id;
    const mBlock = await pair(ids[0], ids[1]), mEnded = await pair(ids[2], ids[3]), mHold = await pair(ids[4], ids[5]);
    await db.query('insert into public.blocks (blocker_id, blocked_id) values ($1, $2)', [ids[0], ids[1]]);
    await db.query('update public.matches set ended_at = now() where id = $1', [mEnded]);
    await db.query('update public.profiles set safety_hold_at = now() where id = $1', [ids[4]]);
    const pb = await plan(mBlock, ids[0], '2027-06-01', DEN), pe = await plan(mEnded, ids[2], '2027-06-01', DEN), ph = await plan(mHold, ids[4], '2027-06-01', DEN);
    await run('2027-06-02 18:07+00');
    for (const [p, a, b] of [[pb, ids[0], ids[1]], [pe, ids[2], ids[3]]]) { assert.equal(await asked(a, p) + await asked(b, p), 0); }
    assert.equal(await asked(ids[4], ph), 0, 'held member not asked'); assert.equal(await asked(ids[5], ph), 1, 'the other person still is');
    await db.query('update public.profiles set safety_hold_at = null where id = $1', [ids[4]]);  // leave no held member for the sweep
    // A suspended member can't answer; a block afterwards doesn't stop an answer about a meeting that happened.
    await db.query("update public.plans set plan_date = (now() at time zone 'America/Denver')::date - 1 where id in ($1, $2)", [pb, ph]);
    await db.query("update public.profiles set status = 'suspended' where id = $1", [ids[5]]);
    await fails(as(ids[5], 'select public.answer_meet_checkin($1, true)', [ph]), /not allowed/);
    await db.query("update public.profiles set status = 'approved' where id = $1", [ids[5]]);
    await as(ids[0], 'select public.answer_meet_checkin($1, true)', [pb]);
  });
  await test('Check-in: the nightly purge leaves check-ins alone; a purged plan takes its questions with it and its answers stay as counts', async () => {
    const p = await plan(xy, X, '2027-07-01', DEN);
    await run('2027-07-02 18:07+00');
    await db.query("insert into public.meet_checkins (plan_id, user_id, plan_date, city_id, met) values ($1, $2, '2027-07-01', $3, true)", [p, X, DEN]);
    await db.query('select public.purge_old_data()');
    assert.equal(await asked(X, p), 1, 'fresh check-in kept by the purge');
    await db.query('delete from public.plans where id = $1', [p]);
    assert.equal(await asked(X, p), 0, 'question deleted with the plan');
    assert.equal((await db.query("select count(*)::int n from public.meet_checkins where plan_id is null and user_id = $1 and plan_date = '2027-07-01'", [X])).rows[0].n, 1, 'answer kept, unlinked');
  });
}

// ---------------------------------------------------------------- banned emails (revised Dec 9)
const Z = '00000000-0000-4000-8000-00000000b4e1', Z2 = '00000000-0000-4000-8000-00000000b4e2', Z3 = '00000000-0000-4000-8000-00000000b4e3';
await db.query("insert into auth.users (id, email) values ($1, 'Zed.Test+tour@gmail.com'), ($2, 'zedtest@googlemail.com'), ($3, 'zed.other@gmail.com')", [Z, Z2, Z3]);
await mk(Z, 'Zed');
const norm = async (e) => (await db.query('select public.normalize_email($1) n', [e])).rows[0].n;
const fp = async (e) => (await db.query('select public.email_fingerprint($1, 1) f', [e])).rows[0].f;
await test('Email normalization: Gmail dots and +tags, googlemail, case and spaces', async () => {
  assert.equal(await norm('Zed.Test+tour@gmail.com'), 'zedtest@gmail.com', 'Gmail dot and plus aliases');
  assert.equal(await norm('z.e.d.t.e.s.t@googlemail.com'), 'zedtest@gmail.com', 'googlemail is gmail');
  assert.equal(await norm('  ZEDTEST@GMAIL.COM  '), 'zedtest@gmail.com', 'case and surrounding spaces');
  assert.equal(await fp('Zed.Test+tour@gmail.com'), await fp('zedtest@googlemail.com'));
});
await test('Email normalization: other providers are never stripped; different addresses stay different', async () => {
  assert.equal(await norm('jo+work@outlook.com'), 'jo+work@outlook.com', 'plus kept outside Gmail');
  assert.equal(await norm('jo.smith@company.com'), 'jo.smith@company.com', 'dots kept outside Gmail');
  assert.notEqual(await fp('jo+work@outlook.com'), await fp('jo@outlook.com'));
  assert.notEqual(await fp('jo.smith@company.com'), await fp('josmith@company.com'));
  assert.notEqual(await fp('zedtest@gmail.com'), await fp('zedtest@yahoo.com'), 'same name, different provider');
  assert.notEqual(await fp('zedtest@gmail.com'), await fp('zedtest2@gmail.com'));
  assert.notEqual(await fp('zed.test@gmail.com.evil.com'), await fp('zedtest@gmail.com'), 'look-alike domains are not Gmail');
  assert.equal(await norm('not an email'), null); assert.equal(await norm('+@gmail.com'), null);
});
await test('Email normalization: no false collisions across a spread of real-looking addresses', async () => {
  const list = ['ann@gmail.com', 'ann1@gmail.com', 'an.n2@gmail.com', 'ann@outlook.com', 'ann+1@outlook.com', 'ann@icloud.com', 'a.nn@icloud.com',
    'ann@me.com', 'ann@offdaydating.com', 'ann.lee@gmail.com', 'annlee@outlook.com', 'ann_lee@gmail.com', 'ann-lee@gmail.com', 'ann@gmail.co'];
  const prints = await Promise.all(list.map(fp));
  assert.equal(new Set(prints).size, list.length, 'every address keeps its own fingerprint');
});
await test('Removing a member does not block their email unless an admin chooses to, with a reason', async () => {
  const before = (await db.query('select count(*)::int n from public.banned_emails')).rows[0].n;
  await fails(as(U.admin, "select public.admin_remove_member($1, 'Harassment, confirmed', true)", [Z]), /choose why/);
  await as(U.admin, "select public.admin_remove_member($1, 'Harassment, confirmed', true, 'abuse')", [Z]);
  assert.equal((await db.query('select count(*)::int n from public.banned_emails')).rows[0].n, before + 1);
  assert.equal((await db.query("select reason from public.banned_emails order by banned_at desc limit 1")).rows[0].reason, 'abuse');
  assert.equal((await db.query("select count(*)::int n from public.banned_emails where fingerprint like '%@%'")).rows[0].n, 0, 'no plain emails stored');
  await fails(mk(Z2, 'Zed again'), /account_unavailable/);
  await mk(Z3, 'Zoe');  // a different address still works
  // An ordinary removal (no tick) blocks nothing.
  const O = '00000000-0000-4000-8000-00000000b4e9';
  await db.query("insert into auth.users (id, email) values ($1, 'ordinary.leaver@outlook.com')", [O]); await mk(O, 'Ola');
  await as(U.admin, "select public.admin_remove_member($1, 'Asked to leave the pilot')", [O]);
  assert.equal((await db.query('select public.is_email_banned($1) b', ['ordinary.leaver@outlook.com'])).rows[0].b, false);
});
await test('A missing ban key never stops a removal: the member is removed and the admin is told the email was not blocked', async () => {
  const K = '00000000-0000-4000-8000-00000000b4eb';
  await db.query("insert into auth.users (id, email) values ($1, 'keyless.case@outlook.com')", [K]); await mk(K, 'Kit');
  const saved = (await db.query("select decrypted_secret from vault.decrypted_secrets where name = 'offday_ban_key'")).rows[0].decrypted_secret;
  await db.query("delete from vault.decrypted_secrets where name = 'offday_ban_key'");
  try {
    const r = (await as(U.admin, "select public.admin_remove_member($1, 'Threats, confirmed', true, 'safety') r", [K]))[0].r;
    assert.equal(r, 'removed_key_missing');
    assert.equal((await db.query('select status from public.profiles where id = $1', [K])).rows[0].status, 'removed', 'removed anyway');
    const last = (await db.query("select action, note from public.admin_audit where member_id = $1 order by id desc limit 1", [K])).rows[0];
    assert.equal(last.action, 'email_not_blocked'); assert.match(last.note, /key is missing/);
  } finally {
    await db.query("insert into vault.decrypted_secrets values ('offday_ban_key', $1)", [saved]);
  }
  assert.equal((await as(U.admin, "select public.admin_remove_member($1, 'Asked to leave the pilot') r", [K]))[0].r, 'removed', 'plain removal');
});
await test('Email normalization trims tabs and newlines as well as spaces', async () => {
  assert.equal(await norm('\tZed.Test@gmail.com\n'), 'zedtest@gmail.com');
});
await test('Banned emails use HMAC-SHA256 with a secret key (RFC 4231 test vector), not a plain hash', async () => {
  const h = (await db.query("select encode(public.hmac_sha256(convert_to('Jefe', 'UTF8'), convert_to('what do ya want for nothing?', 'UTF8')), 'hex') h")).rows[0].h;
  assert.equal(h, '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
  const plain = (await db.query("select encode(sha256(convert_to('zedtest@gmail.com', 'UTF8')), 'hex') h")).rows[0].h;
  assert.equal((await db.query('select count(*)::int n from public.banned_emails where fingerprint = $1', [plain])).rows[0].n, 0);
  await fails(as(X, 'select public.ban_key(1)'), /permission denied/);
  await fails(as(X, "select public.email_fingerprint('a@b.com', 1)"), /permission denied/);
});
await test('Blocking and unblocking are in the decision log; unblocking needs an admin and a reason', async () => {
  const acts = (await db.query("select action from public.admin_audit where member_id = $1 order by id", [Z])).rows.map((r) => r.action);
  assert.deepEqual(acts.slice(-2), ['remove', 'email_blocked']);
  await fails(as(X, "select public.admin_unblock_email('zedtest@gmail.com', 'mistake here')"), /admins only/);
  await fails(as(U.admin, "select public.admin_unblock_email('zedtest@gmail.com', 'x')"), /short reason/);
});
await test('Key rotation: a new key is used for new blocks, and every old block still holds', async () => {
  await db.query("insert into vault.decrypted_secrets values ('offday_ban_key_v2', 'a-different-random-secret-for-key-two')");
  const W = '00000000-0000-4000-8000-00000000b4ea';
  await db.query("insert into auth.users (id, email) values ($1, 'scam.ring@outlook.com')", [W]); await mk(W, 'Wes');
  await as(U.admin, "select public.admin_remove_member($1, 'Scam reports, confirmed', true, 'scam')", [W]);
  assert.equal((await db.query("select key_version from public.banned_emails where reason = 'scam'")).rows[0].key_version, 2);
  assert.equal((await db.query("select public.is_email_banned('zedtest@gmail.com') b")).rows[0].b, true, 'key 1 block still holds');
  assert.equal((await db.query("select public.is_email_banned('scam.ring@outlook.com') b")).rows[0].b, true, 'key 2 block holds');
  const sum = (await as(U.admin, 'select public.admin_banned_summary() s'))[0].s;
  assert.equal(sum.current_key, 2); assert.ok(sum.keys_in_use.every((k) => k.key_present), 'every key in use is present');
  assert.ok(!JSON.stringify(sum).match(/[0-9a-f]{64}/), 'no fingerprints in the summary');
});
await test('Banned list survives the account being deleted; a mistaken block is reversed by an admin', async () => {
  await db.query('delete from auth.users where id = $1', [Z]);
  const Z4 = '00000000-0000-4000-8000-00000000b4e4';
  await db.query("insert into auth.users (id, email) values ($1, 'ZED.TEST@gmail.com')", [Z4]);
  await fails(mk(Z4, 'Zed'), /account_unavailable/);
  assert.equal((await as(U.admin, "select public.admin_unblock_email('Zed.Test@GMAIL.com', 'Wrong person, reviewed') ok"))[0].ok, true);
  assert.equal((await db.query("select count(*)::int n from public.admin_audit where action = 'email_unblocked'")).rows[0].n, 1);
  await mk(Z4, 'Zed');  // a false positive can join after unblocking
});

// ---------------------------------------------------------------- attacker sweep
// Runs last, over everything the tests above created. For each table, the rows a member should see are
// written out here independently of the policies; any extra row a member can read, or any write that
// lands on someone else's row, fails. A new table or a newly callable function fails until listed here.
const OWN = {
  admins: 'false', // non-admins only below
  blocks: 'blocker_id = $1', cities: 'true', role_categories: 'true',
  likes: 'liker_id = $1', match_mutes: 'user_id = $1', notifications: 'user_id = $1', passes: 'user_id = $1',
  photos: 'user_id = $1', meet_checkins: 'user_id = $1', profiles: 'id = $1', push_subscriptions: 'user_id = $1', device_push_tokens: 'user_id = $1', reports: 'reporter_id = $1', stops: 'user_id = $1',
  matches: '$1 in (user_a, user_b)',
  messages: 'exists (select 1 from public.matches m where m.id = match_id and $1 in (m.user_a, m.user_b))',
  plans: `exists (select 1 from public.matches m where m.id = match_id and $1 in (m.user_a, m.user_b) and m.ended_at is null
          and not exists (select 1 from public.blocks b where (b.blocker_id, b.blocked_id) in ((m.user_a, m.user_b), (m.user_b, m.user_a))))`,
};
const CLOSED = ['invites', 'invite_redemptions', 'blocked_terms', 'admin_audit', 'banned_emails', 'app_access', 'security_events', 'member_checks', 'pilot_settings', 'waitlist']; // nobody but the server
const tables = (await db.query("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and relkind = 'r' order by 1")).rows.map((r) => r.relname);
const members = (await db.query('select p.id from public.profiles p where not exists (select 1 from public.admins a where a.user_id = p.id)')).rows.map((r) => r.id);
// Give every member something in each personal table, so the sweep has other people's rows to try.
await db.query("insert into public.photos (user_id, storage_path, position) select id, id || '/sweep.jpg', 5 from public.profiles on conflict do nothing");
await db.query("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) select id, 'https://push.example/sweep-' || id, 'k', 'a' from public.profiles on conflict do nothing");

await test('Attacker sweep: every table is listed, so a new one cannot slip by untested', async () => {
  const unknown = tables.filter((t) => !(t in OWN) && !CLOSED.includes(t));
  assert.deepEqual(unknown, [], 'add these to OWN or CLOSED');
});
await test(`Attacker sweep: signed-out visitors can read no table`, async () => {
  for (const t of tables) await fails(as(null, `select 1 from public.${t} limit 1`), /permission denied/);
});
await test(`Attacker sweep: ${members.length} members x ${tables.length} tables, each sees exactly their own rows`, async () => {
  assert.ok(members.length >= 10, 'enough members to be meaningful');
  for (const m of members) {
    // A removed member has no access any more: they must see nothing at all.
    const hasAccess = (await as(m, 'select public.has_app_access() a'))[0].a;
    for (const t of tables) {
      if (CLOSED.includes(t)) { await fails(as(m, `select 1 from public.${t} limit 1`), /permission denied/); continue; }
      const seen = (await as(m, `select to_jsonb(x)::text j from public.${t} x`)).map((r) => r.j).sort();
      const allowed = !hasAccess ? [] : (await db.query(`select to_jsonb(x)::text j from public.${t} x where ${OWN[t]}`, OWN[t].includes('$1') ? [m] : [])).rows.map((r) => r.j).sort();
      const extra = seen.filter((j) => !allowed.includes(j));
      assert.deepEqual(extra, [], `${m} can read someone else's ${t}`);
      assert.equal(seen.length, allowed.length, `${m} cannot read all of their own ${t}`);
    }
  }
});
await test('Attacker sweep: members cannot change or delete anyone else\'s rows, even with a bare UPDATE or DELETE', async () => {
  // Each attempt runs in a transaction that is rolled back, so nothing is really lost. A bare statement with no
  // WHERE is the real attack: row-level security filters targeted ones through the read rules, but not this.
  // Constant values on purpose: "set x = x" reads x, which the read rules filter; a real attacker writes a value.
  const set = { blocks: 'created_at = now()', likes: 'created_at = now()', match_mutes: 'created_at = now()', notifications: 'read_at = now()',
    passes: 'created_at = now()', photos: 'position = 5', profiles: "first_name = 'X'", push_subscriptions: "p256dh = 'x'", device_push_tokens: "platform = 'ios'", reports: "status = 'open'",
    stops: "day_type = 'off'", matches: 'ended_at = now()', messages: "body = 'x'", plans: "status = 'cancelled'",
    admins: 'user_id = user_id', invites: "note = 'x'", invite_redemptions: 'user_id = user_id', blocked_terms: "kind = 'slur'", admin_audit: "note = 'x'", meet_checkins: 'met = true', banned_emails: "reason = 'x'", app_access: "note = 'x'", security_events: "detail = 'x'", member_checks: "note = 'x'", pilot_settings: 'invites_paused = true', waitlist: "note = 'x'" };
  const notMine = (t) => (t in OWN && OWN[t] !== 'false' ? `not (${OWN[t]})` : 'true');
  let tried = 0;
  for (const m of members.slice(0, 5)) {
    for (const t of tables) {
      if (OWN[t] === 'true') continue; // shared reference lists: no write grant at all, covered by the function and grant checks
      const params = notMine(t).includes('$1') ? [m] : [];
      for (const kind of ['delete', 'update']) {
        const snap = async () => (await db.query(`select count(*) n, md5(coalesce(string_agg(to_jsonb(x)::text, '|' order by to_jsonb(x)::text), '')) h from public.${t} x where ${notMine(t)}`, params)).rows[0];
        const before = await snap();
        await db.exec('begin; savepoint s');
        try {
          await db.exec(`select set_config('request.jwt.claim.sub', '${m}', true); set role authenticated`);
          try { await db.query(kind === 'delete' ? `delete from public.${t}` : `update public.${t} set ${set[t]}`); tried++; await db.exec('reset role'); }
          catch (e) { await db.exec('rollback to savepoint s; reset role'); assert.match(e.message, /permission denied|row-level security/); }
          const after = await snap();
          assert.equal(after.n, before.n, `${m} deleted someone else's ${t}`);
          assert.equal(after.h, before.h, `${m} changed someone else's ${t}`);
        } finally { await db.exec('rollback'); }
      }
    }
  }
  assert.ok(tried > 10, 'some statements actually ran (on own rows)');
});
await test('Attacker sweep: members cannot write rows in someone else\'s name', async () => {
  const [me, them] = members;
  const P = 'with p(a, b) as (select $1::uuid, $2::uuid) ';
  const forged = [
    ['stops', P + 'insert into public.stops (user_id, stop_date, city_id) select b, current_date + 40, $3 from p'],
    ['photos', P + "insert into public.photos (user_id, storage_path, position) select b, b || '/x.jpg', 9 from p"],
    ['reports', P + "insert into public.reports (reporter_id, reported_id, reason) select b, a, 'x' from p"],
    ['profiles', P + "insert into public.profiles (id, first_name, birth_date, mode, terms_version) select b, 'X', '1990-01-01', 'both', '2026-11-30' from p"],
    ['messages', P + "insert into public.messages (match_id, sender_id, body) select m.id, p.b, 'x' from p, public.matches m limit 1"],
    ['likes', P + 'insert into public.likes (liker_id, likee_id) select b, a from p'],
    ['push_subscriptions', P + "insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) select b, 'https://x/forged', 'k', 'a' from p"],
  ];
  for (const [, sql] of forged) {
    await fails(as(me, sql.replace('$3', String(CHI)), [me, them]), /permission denied|row-level security/);
  }
});
await test('Roles: travel nurses, sales and field work are on the list, grouped by industry', async () => {
  const r = await as(U.amy, "select name, industry from public.role_categories where industry in ('Healthcare', 'Sales and consulting', 'Field work and trades') order by sort");
  assert.equal(r.length, 7);
  assert.ok(r.some((x) => x.name === 'Travel nurse'));
  assert.ok(r.some((x) => x.name === 'Sales and account management'));
});
await test('Route count: a number only, hidden below 3, and it respects every visibility rule', async () => {
  const ids = ['00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-00000000d002', '00000000-0000-4000-8000-00000000d003',
    '00000000-0000-4000-8000-00000000d004', '00000000-0000-4000-8000-00000000d005', '00000000-0000-4000-8000-00000000d006'];
  const [NEW, A1, A2, A3, A4, A5] = ids;
  for (const id of ids) await db.query('insert into auth.users (id) values ($1)', [id]);
  await mk(NEW, 'Newt', "tour_name='Gold Run'");
  for (const [i, id] of [A1, A2, A3, A4, A5].entries()) await mk(id, 'Peer' + i);
  await db.query("update public.profiles set status = 'approved' where id = any($1)", [[A1, A2, A3, A4, A5]]);
  const when = day(60);
  for (const id of [A1, A2, A3, A4, A5]) await as(id, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [id, when, DEN]);
  await as(NEW, 'insert into public.stops (user_id, stop_date, city_id) values ($1,$2,$3)', [NEW, when, DEN]);
  const count = async () => (await as(NEW, 'select public.my_route_count() n'))[0].n;

  assert.equal(await count(), 5, 'a pending member sees how many approved people cross the route');
  const shape = await as(NEW, 'select * from public.my_route_count()');
  assert.deepEqual(Object.keys(shape[0]), ['my_route_count'], 'one number, nothing else');

  await db.query("update public.profiles set reveal_city_on_day = true where id = $1", [A5]);
  await db.query("update public.profiles set snoozed = true where id = $1", [A4]);
  assert.equal(await count(), 3, 'reveal-on-the-day and snoozed members are left out');

  await db.query("update public.profiles set tour_name = 'gold run' where id = $1", [A3]);
  assert.equal(await count(), null, 'same tour with hide on drops it to 2, which is hidden');

  await db.query("update public.profiles set tour_name = null, snoozed = false where id in ($1, $2)", [A3, A4]);
  assert.equal(await count(), 4);
  await as(A4, "select public.block_member($1, null, null)", [NEW]);
  assert.equal(await count(), 3, 'a block either way removes them');

  await db.query("update public.profiles set status = 'suspended' where id = $1", [NEW]);
  assert.equal(await count(), null, 'suspended members get nothing');
  await fails(as(null, 'select public.my_route_count()'), /permission denied/);
});
// ---------------------------------------------------------------- safety hold, urgent alerts, audit log
{
  const ids = Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000e00${i + 1}`);
  const [H1, H2, H3, H4, H5, H6, H7] = ids;
  for (const id of ids) { await db.query('insert into auth.users (id) values ($1)', [id]); await mk(id, 'Safe' + id.slice(-1)); }
  await db.query("update public.profiles set status = 'approved' where id = any($1)", [ids]);
  const matchOf = async (a, b) => { await as(a, 'select public.like_member($1)', [b]); return (await as(b, 'select public.like_member($1) m', [a]))[0].m; };
  await matchOf(H1, H2); const m23 = await matchOf(H2, H3), m45 = await matchOf(H4, H5);
  const prof = async (u) => (await db.query('select status, safety_hold_at, removed_at from public.profiles where id = $1', [u])).rows[0];
  const audit = async (u) => (await db.query('select action, actor from public.admin_audit where member_id = $1 order by id', [u])).rows;
  const urgent = async () => Number((await db.query("select count(*) n from public.notifications where user_id = $1 and kind = 'urgent_report'", [U.admin])).rows[0].n);
  const send = (u, m) => as(u, 'insert into public.messages (match_id, body) values ($1, $2)', [m, 'hello there']);

  await test('Safety hold: a level 1 report from a match holds the reported member, alerts admins and logs it', async () => {
    const before = await urgent();
    await as(H1, "select public.block_member($1, 'Assault, violence or threats', 'test')", [H2]);
    const r = (await db.query('select level, extract(epoch from due_at - created_at)/3600 as h from public.reports where reported_id = $1', [H2])).rows[0];
    assert.equal(r.level, 1);
    assert.equal(Number(r.h), 12, 'level 1 is due in 12 hours');
    assert.ok((await prof(H2)).safety_hold_at, 'held');
    assert.equal((await prof(H2)).status, 'approved', 'a hold is not a suspension');
    assert.equal(await urgent(), before + 1, 'admin alerted');
    assert.deepEqual(await audit(H2), [{ action: 'safety_hold', actor: null }], 'logged as automatic');
  });
  await test('Safety hold: the held member disappears for others and their chats are paused both ways', async () => {
    assert.equal((await as(H4, 'select * from public.get_profile_card($1)', [H2])).length, 0, 'not discoverable');
    assert.ok(!(await as(H6, 'select id from public.discover_feed(50)')).some((x) => x.id === H2), 'not in Discover');
    await fails(send(H2, m23), /row-level security/);
    await fails(send(H3, m23), /row-level security/);
  });
  await test('Safety hold: one stranger alone cannot take someone off; a second level 1 reporter can', async () => {
    const before = await urgent();
    await as(H6, "select public.block_member($1, 'Under 18', null)", [H4]);
    assert.equal((await prof(H4)).safety_hold_at, null, 'no match, single report: no hold');
    assert.equal(await urgent(), before + 1, 'but the admin is still alerted');
    assert.equal((await audit(H4))[0].action, 'no_auto_hold');
    await send(H4, m45);
    await as(H7, "select public.block_member($1, 'Assault, violence or threats', null)", [H4]);
    assert.ok((await prof(H4)).safety_hold_at, 'second level 1 reporter this week: held');
  });
  await test('Report levels: harassment is level 2 (24h); a third reporter in a week moves a report up', async () => {
    await as(H5, "select public.block_member($1, 'Harassment or abuse', null)", [H6]);
    await as(H7, "select public.block_member($1, 'Other', null)", [H6]);
    await as(H3, "select public.block_member($1, 'Other', null)", [H6]);
    const lv = (await db.query('select level, extract(epoch from due_at - created_at)/3600 h from public.reports where reported_id = $1 order by created_at', [H6])).rows;
    assert.deepEqual(lv.map((x) => [x.level, Number(x.h)]), [[2, 24], [3, 72], [2, 24]]);
  });
  await test('Members cannot lift their own hold, or see or change the audit log', async () => {
    await fails(as(H2, 'update public.profiles set safety_hold_at = null where id = $1', [H2]), /permission denied/);
    await fails(as(H2, 'update public.profiles set removed_at = null where id = $1', [H2]), /permission denied/);
    await fails(as(H2, 'select * from public.admin_audit'), /permission denied/);
    await fails(as(U.admin, 'select * from public.admin_audit'), /permission denied/, 'even admins read it only through the function');
    assert.equal((await as(H2, 'select * from public.admin_audit_log()')).length, 0);
    assert.equal((await as(H2, 'select * from public.admin_report_queue()')).length, 0);
    await fails(as(H2, "select public.admin_hold($1, false, 'let me out')", [H2]), /admins only/);
    await fails(as(H2, "select public.admin_remove_member($1, 'bye bye')", [H3]), /admins only/);
    await fails(as(H2, "insert into public.notifications (user_id, kind) values ($1, 'urgent_report')", [U.admin]), /permission denied|row-level security/);
  });
  await test('Audit log: nobody can edit or delete an entry, not even the database owner', async () => {
    await fails(db.query("update public.admin_audit set note = 'changed'"), /cannot be changed/);
    await fails(db.query('delete from public.admin_audit'), /cannot be changed/);
  });
  await test('Admin queue: level 1 first, with names, hold state and whether they had a match', async () => {
    const q = await as(U.admin, 'select * from public.admin_report_queue()');
    assert.equal(q[0].level, 1);
    const h2 = q.find((x) => x.reported_id === H2);
    assert.equal(h2.reporter_name, 'Safe1'); assert.equal(h2.reported_on_hold, true); assert.equal(h2.had_match, true);
  });
  await test('Decisions need a reason; dismissing the report behind a hold lifts it, and every step is logged', async () => {
    const rep = (await db.query('select id from public.reports where reported_id = $1', [H2])).rows[0].id;
    await fails(as(U.admin, "select public.admin_resolve_report($1, 'dismissed')", [rep]), /short reason/);
    await as(U.admin, "select public.admin_resolve_report($1, 'dismissed', 'Chat shows no threat')", [rep]);
    assert.equal((await prof(H2)).safety_hold_at, null, 'hold lifted');
    const r = (await db.query('select first_look_at, first_look_by from public.reports where id = $1', [rep])).rows[0];
    assert.ok(r.first_look_at); assert.equal(r.first_look_by, U.admin);
    assert.deepEqual((await audit(H2)).map((x) => x.action), ['safety_hold', 'report_dismissed', 'lift_hold']);
    assert.equal((await audit(H2))[1].actor, U.admin);
    await send(H3, m23);
  });
  await test('Suspended members can no longer message their matches (fix)', async () => {
    await as(U.admin, "select public.admin_set_member($1, 'suspended', null, 'Under review')", [H3]);
    await fails(send(H3, m23), /row-level security/);
    await fails(send(H2, m23), /row-level security/);
    await as(U.admin, "select public.admin_set_member($1, 'approved', null, 'Cleared')", [H3]);
    await send(H3, m23);
    assert.deepEqual((await audit(H3)).map((x) => x.action), ['suspend', 'reinstate']);
  });
  await test('Permanent removal: needs a reason, ends chats, is final, and is logged', async () => {
    await fails(as(U.admin, "select public.admin_remove_member($1, '')", [H4]), /short reason/);
    await as(U.admin, "select public.admin_remove_member($1, 'Two credible assault reports')", [H4]);
    const p = await prof(H4);
    // Lifecycle v2: removal has its own final status, and a safety hold stays on record.
    assert.equal(p.status, 'removed'); assert.ok(p.removed_at);
    assert.ok((await db.query('select ended_at from public.matches where id = $1', [m45])).rows[0].ended_at, 'chats ended');
    await fails(as(U.admin, "select public.admin_set_member($1, 'approved')", [H4]), /cannot be reinstated|only profiles in review|grant access first/);
    assert.ok(!(await as(U.admin, 'select id from public.admin_member_queue()')).some((x) => x.id === H4), 'off the member list');
    const log = await as(U.admin, 'select * from public.admin_audit_log(500)');
    assert.ok(log.some((x) => x.action === 'remove' && x.member_name === 'Safe4' && x.actor_name === 'Aubrey'));
    assert.ok(log.some((x) => x.action === 'safety_hold' && x.actor_name === 'Automatic'));
  });
}
await test('Day notes: private to their owner and limited to 500 characters', async () => {
  const [a, b] = members;
  const mine = (await as(a, 'select id from public.stops limit 1'))[0];
  assert.ok(mine, 'member has a stop');
  await as(a, "update public.stops set note = 'Lobby call 2pm' where id = $1", [mine.id]);
  assert.equal((await as(b, 'select note from public.stops where id = $1', [mine.id])).length, 0, 'nobody else can read it');
  await fails(as(a, 'update public.stops set note = $2 where id = $1', [mine.id, 'x'.repeat(501)]), /check constraint/);
});
await test('Attacker sweep: only the listed functions are callable, and none by signed-out visitors', async () => {
  const MEMBER = ['admin_create_invite', 'admin_member_queue', 'admin_resolve_report', 'admin_set_member', 'block_member', 'can_send_in',
    'can_view_photo_owner', 'crossroads', 'discover_feed', 'ended_matches', 'get_profile_card', 'guess_cities', 'is_admin', 'like_member',
    'mark_crossroads_read', 'mark_match_read', 'my_blocks', 'my_matches', 'my_route_count', 'admin_hold', 'admin_remove_member', 'admin_report_queue', 'admin_audit_log', 'admin_pilot_stats', 'admin_unblock_email', 'admin_banned_summary', 'answer_meet_checkin', 'pass_member', 'propose_plan', 'suggest_plan_time', 'redeem_invite', 'register_push', 'register_device_push', 'respond_plan',
    'search_cities', 'unblock_member', 'unmatch', 'has_app_access', 'admin_grant_access', 'admin_revoke_access', 'admin_access_list', 'admin_security_events', 'submit_for_review', 'admin_approve', 'admin_reject', 'admin_request_changes', 'admin_suspend', 'admin_reinstate', 'admin_set_reapply_block', 'admin_set_check', 'admin_member_checks',
    'admin_create_pilot_invite', 'admin_pilot_dashboard', 'admin_pilot_invites', 'admin_pilot_members', 'admin_pilot_settings', 'admin_revoke_invite', 'admin_set_invite_allowance', 'admin_set_invites_paused', 'admin_set_test_account'];
  const callable = async (role) => (await db.query(`select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype and has_function_privilege($1, p.oid, 'execute') order by 1`, [role])).rows.map((r) => r.proname);
  const auth = await callable('authenticated');
  assert.deepEqual(auth.filter((f) => !MEMBER.includes(f)), [], 'callable by members but not on the list');
  assert.deepEqual(await callable('anon'), [], 'callable by signed-out visitors');
});
await test('Attacker sweep: admin functions refuse non-admins', async () => {
  const m = members[0];
  assert.equal((await as(m, 'select * from public.admin_member_queue()')).length, 0, 'queue is empty for non-admins');
  await fails(as(m, "select public.admin_resolve_report(gen_random_uuid(), 'dismissed', 'x')"), /admins only/);
  await fails(as(m, "select public.admin_set_member($1, 'approved')", [members[1]]), /admins only/);
  await fails(as(m, "select public.admin_create_invite('ATTACK1')"), /admins only/);
  // Pilot tools (invites, dashboard, test accounts): admin only.
  for (const sql of ["select public.admin_create_pilot_invite('x')", 'select public.admin_pilot_dashboard()', 'select public.admin_pilot_settings()', "select public.admin_revoke_invite('ABCDEFGH')",
    'select public.admin_set_invite_allowance(5)', 'select public.admin_set_invites_paused(true)', `select public.admin_set_test_account('${members[1]}', true)`])
    await fails(as(m, sql), /admins only/);
  for (const f of ['admin_pilot_invites', 'admin_pilot_members']) assert.equal((await as(m, `select * from public.${f}()`)).length, 0, `${f} is empty for non-admins`);
});

await test('Rollback script for the Dec 2 pilot tools runs cleanly (tried inside a transaction, then undone)', async () => {
  const sql = readFileSync(new URL('../../supabase/rollback/20261202_pilot_tools_rollback.sql', import.meta.url), 'utf8')
    .replace(/^begin;$/m, '').replace(/^commit;$/m, '');
  await db.exec('begin');
  try {
    // Rollbacks run newest first: undo the later security-alerts update before this one.
    await db.exec(readFileSync(new URL('../../supabase/rollback/20261210_security_alerts_rollback.sql', import.meta.url), 'utf8'));
    await db.exec(sql);
    const left = (await db.query("select count(*)::int n from pg_class where relname in ('meet_checkins', 'banned_emails')")).rows[0].n;
    assert.equal(left, 0, 'tables removed');
    assert.equal((await db.query("select count(*)::int n from pg_trigger where tgname = 'profiles_refuse_banned'")).rows[0].n, 0);
  } finally { await db.exec('rollback'); }
  assert.equal((await db.query("select count(*)::int n from pg_class where relname = 'meet_checkins'")).rows[0].n, 1, 'undone after the test');
});

// ---------------------------------------------------------------- private access gate (9 Dec 2026)
{
  const OUT = '00000000-0000-4000-8000-00000000c0d1';   // waitlisted, signed up before the gate, has data
  const NEW = '00000000-0000-4000-8000-00000000c0d2';   // waitlisted, brand new, no data
  const TEAM = '00000000-0000-4000-8000-00000000c0d3';  // internal tester, allowed
  await db.query("insert into auth.users (id, email) values ($1, 'early.signup@outsider.test'), ($2, 'brand.new@outsider.test'), ($3, 'Tester.One@Team.test')", [OUT, NEW, TEAM]);
  // The exposure as it happened: a profile, photos and travel dates written before the gate existed.
  await db.query("insert into public.profiles (id, first_name, birth_date, mode, terms_version) values ($1, 'Early', '1992-02-02', 'both', '2026-11-30')", [OUT]);
  await db.query("insert into public.photos (user_id, storage_path, position) values ($1::uuid, $1::text || '/a.jpg', 0)", [OUT]);
  await db.query("insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, current_date + 7, $2, 'off')", [OUT, DEN]);
  await mk(TEAM, 'Tess');

  const FUNCS = [
    ['discover_feed', 'select * from public.discover_feed(20)'], ['crossroads', 'select * from public.crossroads()'],
    ['my_matches', 'select * from public.my_matches()'], ['ended_matches', 'select * from public.ended_matches()'],
    ['get_profile_card', 'select * from public.get_profile_card($1)', [U.amy]], ['like_member', 'select public.like_member($1)', [U.amy]],
    ['pass_member', 'select public.pass_member($1)', [U.amy]], ['block_member', "select public.block_member($1, null, null)", [U.amy]],
    ['my_blocks', 'select * from public.my_blocks()'], ['my_route_count', 'select public.my_route_count()'],
    ['mark_crossroads_read', 'select public.mark_crossroads_read()'], ['redeem_invite', "select public.redeem_invite('od-anything')"],
    ['register_push', "select public.register_push('https://push.example/x', 'k', 'a', 'ua')"],
  ];

  await test('Access gate: a waitlisted account that signed up before the gate (existing session) is refused by every member function', async () => {
    for (const [, sql, params] of FUNCS) await fails(as(OUT, sql, params || []), /private testing/);
  });
  await test('Access gate: a waitlisted account cannot read any member table, not even its own uploaded profile, photos or dates', async () => {
    const tables = (await db.query("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'select') order by 1")).rows.map((r) => r.relname);
    assert.ok(tables.length >= 15, 'enough tables checked');
    for (const t of tables) assert.equal((await as(OUT, `select 1 from public.${t}`)).length, 0, `waitlisted account reads ${t}`);
  });
  await test('Access gate: a waitlisted account cannot create a profile, upload a photo, add dates, like, message or report', async () => {
    await fails(as(NEW, "insert into public.profiles (id, first_name, birth_date, mode, terms_version) values ($1, 'New', '1990-01-01', 'both', '2026-11-30')", [NEW]), /row-level security/);
    await fails(as(OUT, "insert into public.photos (user_id, storage_path, position) values ($1::uuid, $1::text || '/b.jpg', 1)", [OUT]), /row-level security/);
    await fails(as(OUT, "insert into public.stops (user_id, stop_date, city_id) values ($1, current_date + 9, $2)", [OUT, DEN]), /row-level security/);
    await fails(as(OUT, "insert into public.likes (liker_id, likee_id) values ($1, $2)", [OUT, U.amy]), /row-level security|permission denied/);
    await fails(as(OUT, "insert into public.reports (reporter_id, reported_id, reason) values ($1, $2, 'x')", [OUT, U.amy]), /row-level security|permission denied/);
    await as(OUT, "update public.profiles set first_name = 'Changed' where id = $1", [OUT]); // filtered: matches no row
    assert.equal((await db.query('select first_name from public.profiles where id = $1', [OUT])).rows[0].first_name, 'Early', 'own profile cannot be edited either');
  });
  await test('Access gate: nothing a waitlisted account uploaded is visible to team members, and it is all still preserved', async () => {
    assert.equal((await as(TEAM, 'select * from public.get_profile_card($1)', [OUT])).length, 0, 'no profile card');
    assert.equal((await as(TEAM, 'select 1 from public.discover_feed(200) d where d.id = $1', [OUT])).length, 0, 'not in Discover');
    const kept = (await db.query('select (select count(*) from public.profiles where id = $1)::int p, (select count(*) from public.photos where user_id = $1)::int ph, (select count(*) from public.stops where user_id = $1)::int st', [OUT])).rows[0];
    assert.deepEqual(kept, { p: 1, ph: 1, st: 1 }, 'records preserved, nothing deleted');
  });
  await test('Access gate: allowlisted tester works normally (email matched without regard to case or spaces)', async () => {
    assert.equal((await as(TEAM, 'select public.has_app_access() ok'))[0].ok, true);
    await as(TEAM, 'select * from public.crossroads()');
    await as(TEAM, 'select * from public.discover_feed(20)');
    assert.equal((await as(TEAM, 'select first_name from public.profiles where id = $1', [TEAM]))[0].first_name, 'Tess');
  });
  await test('Access gate: revoking access cuts off an existing session at once; granting it back restores it; both audited', async () => {
    await fails(as(TEAM, "select public.admin_revoke_access('tester.one@team.test', 'testing revoke')"), /admins only/);
    assert.equal((await as(U.admin, "select public.admin_revoke_access(' Tester.One@team.test ', 'end of test window') ok"))[0].ok, true);
    await fails(as(TEAM, 'select * from public.crossroads()'), /private testing/);
    assert.equal((await as(TEAM, 'select 1 from public.profiles')).length, 0);
    assert.equal((await as(U.admin, "select public.admin_grant_access('tester.one@team.test', 'back for round two') ok"))[0].ok, true);
    await as(TEAM, 'select * from public.crossroads()');
    const log = (await db.query("select action from public.admin_audit where action in ('access_revoked', 'access_granted') order by at")).rows.map((r) => r.action);
    assert.deepEqual(log.slice(-2), ['access_revoked', 'access_granted']);
    const list = await as(U.admin, 'select * from public.admin_access_list()');
    assert.ok(list.some((r) => r.email === 'tester.one@team.test' && r.revoked_at === null && r.has_account));
    await fails(as(TEAM, 'select * from public.admin_access_list()'), /admins only/);
    await fails(as(U.admin, "select public.admin_grant_access('someone@x.test', 'no')"), /short reason/);
  });
  await test('Access gate: signed-out visitors and the original function bodies are unreachable', async () => {
    await fails(as(null, 'select * from public.crossroads()'), /permission denied/);
    await fails(as(null, 'select public.has_app_access()'), /permission denied/);
    await fails(as(TEAM, 'select * from public.crossroads__core()'), /permission denied/);
    await fails(as(OUT, 'select * from public.discover_feed__core(20)'), /permission denied/);
    await fails(as(OUT, 'select public.require_app_access()'), /permission denied/);
  });
  await test('Access gate: every function a signed-in user can call is gated, admin-only, or a listed helper (catches future migrations)', async () => {
    // forget_device_push: callable signed out by design (a phone removing its own registration with its own code).
    const EXEMPT = ['is_admin', 'has_app_access', 'can_send_in', 'can_view_photo_owner', 'search_cities', 'guess_cities', 'forget_device_push'];
    const rows = (await db.query(`select p.proname, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')`)).rows;
    const ungated = rows.filter((r) => !EXEMPT.includes(r.proname) && !r.prosrc.includes('require_app_access') && !(r.proname.startsWith('admin_') && r.prosrc.includes('is_admin()')));
    assert.deepEqual(ungated.map((r) => r.proname), [], 'gate these functions');
  });
  await test('Access gate: every member table carries the gate policy', async () => {
    const missing = (await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'select,insert,update,delete')
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname = 'private_access_gate' and p.permissive = 'RESTRICTIVE')`)).rows.map((r) => r.relname);
    assert.deepEqual(missing, []);
  });
  await test('Access gate: rollback script restores the original functions and removes the gate (run in a transaction, then undone)', async () => {
    const sql = readFileSync(new URL('../../supabase/rollback/20261210_private_access_gate_rollback.sql', import.meta.url), 'utf8');
    await db.exec('begin');
    try {
      await db.exec(sql);
      assert.equal((await db.query("select count(*)::int n from pg_proc where proname like '%\\_\\_core'")).rows[0].n, 0);
      assert.equal((await db.query("select count(*)::int n from pg_policies where policyname = 'private_access_gate'")).rows[0].n, 0);
      assert.ok((await as(OUT, 'select * from public.crossroads()')) !== undefined, 'original crossroads callable again');
      assert.equal((await db.query("select count(*)::int n from public.app_access")).rows[0].n > 0, true, 'access list kept');
    } finally { await db.exec('rollback'); }
    await fails(as(OUT, 'select * from public.crossroads()'), /private testing/);
  });
}

// ---------------------------------------------------------------- security alerts (9 Dec 2026)
{
  const alertsFor = async (a) => (await db.query("select count(*)::int n from public.notifications where kind = 'admin_alert' and alert = $1", [a])).rows[0].n;
  await test('Security alerts: a new account on the access list is recorded and alerts the admins', async () => {
    const before = await alertsFor('new_account');
    const id = '00000000-0000-4000-8000-00000000a1e1';
    // As in production: access is granted first, then the person signs in.
    await db.query("insert into public.app_access (email, note) values ('new.tester@team.test', 'granted before sign-in')");
    await db.query("insert into auth.users (id, email) values ($1, 'new.tester@team.test')", [id]);
    const ev = (await db.query("select kind, detail from public.security_events where user_id = $1", [id])).rows;
    assert.deepEqual(ev.map((e) => e.kind), ['new_account']);
    assert.equal(await alertsFor('new_account'), before + 1, 'one alert per admin (1 admin in tests)');
  });
  await test('Security alerts: a new account NOT on the access list is flagged as such', async () => {
    const id = '00000000-0000-4000-8000-00000000a1e2';
    await db.query("insert into auth.users (id, email) values ($1, 'stranger@outsider.test')", [id]);
    const ev = (await db.query("select kind, detail from public.security_events where user_id = $1", [id])).rows[0];
    assert.equal(ev.kind, 'new_account_unlisted');
    assert.match(ev.detail, /NOT on access list/);
    assert.ok(await alertsFor('new_account_unlisted') >= 1);
  });
  await test('Security alerts: granting or revoking access and removing a member raise alerts; quiet for 30 minutes after one', async () => {
    await db.query("delete from public.notifications where kind = 'admin_alert' and alert = 'access_change'");
    await as(U.admin, "select public.admin_grant_access('someone.new@team.test', 'alert test grant')");
    await as(U.admin, "select public.admin_revoke_access('someone.new@team.test', 'alert test revoke')");
    const kinds = (await db.query("select kind from public.security_events where kind like 'access_%' order by id desc limit 2")).rows.map((r) => r.kind);
    assert.deepEqual(kinds.sort(), ['access_granted', 'access_revoked']);
    assert.equal(await alertsFor('access_change'), 1, 'second change within 30 minutes is recorded but not pushed again');
  });
  await test('Security alerts: 5 failed sign-ins for one address within 15 minutes raise one alert; the address is never stored', async () => {
    await db.query("delete from public.security_events where kind like 'signin_failure%'");
    await db.query("delete from public.notifications where kind = 'admin_alert' and alert = 'signin_failures'");
    for (let i = 0; i < 4; i++) await db.query("select public.record_signin_failure('Target.Person@gmail.com', 'wrong_code')");
    assert.equal(await alertsFor('signin_failures'), 0, 'no alert at 4');
    await db.query("select public.record_signin_failure('target.person@gmail.com', 'wrong_code')");
    assert.equal(await alertsFor('signin_failures'), 1, 'alert at 5');
    await db.query("select public.record_signin_failure('target.person@gmail.com', 'wrong_code')");
    assert.equal(await alertsFor('signin_failures'), 1, 'no repeat within 30 minutes');
    const leaked = (await db.query("select count(*)::int n from public.security_events where coalesce(email_fp,'') ilike '%gmail%' or coalesce(detail,'') ilike '%gmail%'")).rows[0].n;
    assert.equal(leaked, 0, 'no email address stored anywhere in events');
  });
  await test('Security alerts: members cannot read events, record failures or see the admin view; admins see no fingerprints', async () => {
    await fails(as(U.amy, 'select 1 from public.security_events'), /permission denied/);
    await fails(as(U.amy, "select public.record_signin_failure('x@y.z', 'wrong_code')"), /permission denied/);
    await fails(as(null, "select public.record_signin_failure('x@y.z', 'wrong_code')"), /permission denied/);
    await fails(as(U.amy, 'select * from public.admin_security_events(10)'), /admins only/);
    const rows = await as(U.admin, 'select * from public.admin_security_events(10)');
    assert.ok(rows.length > 0);
    assert.deepEqual(Object.keys(rows[0]).sort(), ['at', 'detail', 'kind', 'user_id']);
  });
  await test('Security alerts: rollback script runs cleanly (in a transaction, then undone)', async () => {
    const sql = readFileSync(new URL('../../supabase/rollback/20261210_security_alerts_rollback.sql', import.meta.url), 'utf8');
    await db.exec('begin');
    try {
      await db.exec(sql);
      assert.equal((await db.query("select count(*)::int n from pg_trigger where tgname in ('security_new_account', 'security_admin_audit')")).rows[0].n, 0);
    } finally { await db.exec('rollback'); }
  });
}

// ---------------------------------------------------------------- membership lifecycle (agreed model v2)
{
  const M = '00000000-0000-4000-8000-00000000b001', R = '00000000-0000-4000-8000-00000000b002', X = '00000000-0000-4000-8000-00000000b003';
  const st = async (id) => (await db.query('select status::text s from public.profiles where id = $1', [id])).rows[0].s;
  const strict = async (fn) => { await db.exec("set offday.allow_any_status = ''"); try { await fn(); } finally { await db.exec("set offday.allow_any_status = 'on'"); } };
  await db.query("insert into auth.users (id, email) values ($1, 'maya@team.test'), ($2, 'rio@team.test'), ($3, 'no.access@outsider.test')", [M, R, X]);
  for (const [id, n] of [[M, 'Maya'], [R, 'Rio'], [X, 'Xan']]) {
    await db.query("insert into public.profiles (id, first_name, birth_date, mode, terms_version) values ($1, $2, '1993-03-03', 'date', '2026-11-30')", [id, n]);
  }

  await test('Lifecycle: new profiles start in profile setup; a member cannot submit without a photo, then can', async () => {
    assert.equal(await st(M), 'profile_setup');
    await strict(async () => {
      await fails(as(M, 'select public.submit_for_review()'), /add at least one photo/);
      await db.query("insert into public.photos (user_id, storage_path, position) values ($1::uuid, $1::text || '/1.jpg', 0)", [M]);
      assert.equal((await as(M, 'select public.submit_for_review() r'))[0].r, 'in_review');
    });
    assert.equal(await st(M), 'in_review');
  });
  await test('Lifecycle: a member cannot change their own status directly, and a direct jump is refused by the database', async () => {
    await strict(async () => {
      await fails(as(M, "update public.profiles set status = 'approved' where id = $1", [M]), /permission denied|can only change/);
      await fails(db.query("update public.profiles set status = 'suspended' where id = $1", [M]), /not allowed: in_review to suspended/);
    });
    assert.equal(await st(M), 'in_review');
  });
  await test('Lifecycle: approval needs an admin, a reason, a profile in review AND access; it notifies the member', async () => {
    await strict(async () => {
      await fails(as(U.amy, "select public.admin_approve($1, 'looks good to me')", [M]), /admins only/);
      await fails(as(U.admin, "select public.admin_approve($1, 'ok')", [M]), /short reason/);
      await db.query("insert into public.photos (user_id, storage_path, position) values ($1::uuid, $1::text || '/1.jpg', 0)", [X]);
      await db.query("update public.profiles set status = 'in_review' where id = $1", [X]);
      await fails(as(U.admin, "select public.admin_approve($1, 'profile complete')", [X]), /not on the access list/);
      await as(U.admin, "select public.admin_approve($1, 'profile complete, credits seen')", [M]);
    });
    assert.equal(await st(M), 'approved');
    assert.equal((await db.query("select count(*)::int n from public.notifications where user_id = $1 and kind = 'approved'", [M])).rows[0].n, 1);
    assert.equal((await db.query("select action from public.admin_audit where member_id = $1 order by at desc limit 1", [M])).rows[0].action, 'approve');
  });
  await test('Lifecycle: suspend and reinstate never touch a safety hold', async () => {
    await db.query('update public.profiles set safety_hold_at = now() where id = $1', [M]);
    await strict(async () => {
      await as(U.admin, "select public.admin_suspend($1, 'checking a report')", [M]);
      assert.equal(await st(M), 'suspended');
      await fails(as(U.admin, "select public.admin_suspend($1, 'again please')", [M]), /only approved members/);
      await as(U.admin, "select public.admin_reinstate($1, 'report closed, no action')", [M]);
    });
    assert.equal(await st(M), 'approved');
    assert.ok((await db.query('select safety_hold_at from public.profiles where id = $1', [M])).rows[0].safety_hold_at, 'hold still on after reinstate');
  });
  await test('Lifecycle: the old Approve button no longer lifts a safety hold and cannot set a Verified badge', async () => {
    await strict(async () => {
      await as(U.admin, "select public.admin_suspend($1, 'second check')", [M]);
      await as(U.admin, "select public.admin_set_member($1, 'approved', null, 'back again')", [M]);
      await fails(as(U.admin, "select public.admin_set_member($1, null, 'verified', 'trust me')", [M]), /record a check/);
    });
    assert.equal(await st(M), 'approved');
    assert.ok((await db.query('select safety_hold_at from public.profiles where id = $1', [M])).rows[0].safety_hold_at, 'hold still on');
    await db.query('update public.profiles set safety_hold_at = null where id = $1', [M]);
  });
  await test('Lifecycle: decline sets a 90-day reapply date; reapplying early is refused; a block needs a reason and stops reapplying', async () => {
    await db.query("insert into public.photos (user_id, storage_path, position) values ($1::uuid, $1::text || '/1.jpg', 0)", [R]);
    await strict(async () => {
      await as(R, 'select public.submit_for_review()');
      await as(U.admin, "select public.admin_reject($1, 'photos do not show the applicant')", [R]);
      assert.equal(await st(R), 'rejected');
      const days = (await db.query("select round(extract(epoch from reapply_after - rejected_at) / 86400)::int d from public.profiles where id = $1", [R])).rows[0].d;
      assert.equal(days, 90);
      await fails(as(R, 'select public.submit_for_review()'), /you can reapply from/);
      await db.query("update public.profiles set reapply_after = now() - interval '1 day' where id = $1", [R]);
      await fails(as(U.admin, "select public.admin_set_reapply_block($1, true, 'no')", [R]), /short reason/);
      await as(U.admin, "select public.admin_set_reapply_block($1, true, 'threatening messages to staff')", [R]);
      await fails(as(R, 'select public.submit_for_review()'), /not available/);
      await as(U.admin, "select public.admin_set_reapply_block($1, false, 'appeal accepted after review')", [R]);
      assert.equal((await as(R, 'select public.submit_for_review() r'))[0].r, 'in_review');
    });
  });
  await test('Lifecycle: removal is final, revokes access and keeps any hold; nothing can bring a removed member back', async () => {
    await db.query('update public.profiles set safety_hold_at = now() where id = $1', [M]);
    await strict(async () => {
      await as(U.admin, "select public.admin_remove_member($1, 'repeated harassment')", [M]);
      assert.equal(await st(M), 'removed');
      await fails(as(U.admin, "select public.admin_reinstate($1, 'changed my mind')", [M]), /only suspended/);
      await fails(db.query("update public.profiles set status = 'approved' where id = $1", [M]), /not allowed: removed to approved/);
    });
    assert.ok((await db.query("select revoked_at from public.app_access where email = 'maya@team.test'")).rows[0].revoked_at, 'access revoked');
    assert.ok((await db.query('select safety_hold_at from public.profiles where id = $1', [M])).rows[0].safety_hold_at, 'hold kept on record');
    await fails(as(M, 'select * from public.crossroads()'), /private testing/);
  });
  await test('Checks: a work check needs evidence; identity cannot be passed by hand; the badge shows only while passed; members cannot read checks', async () => {
    await strict(async () => {
      await fails(as(U.admin, "select public.admin_set_check($1, 'professional', 'passed', null, 'seems legit')", [R]), /say what was seen/);
      await fails(as(U.admin, "select public.admin_set_check($1, 'identity', 'passed', 'id_provider', 'looked at the ID')", [R]), /only by the ID provider/);
      await as(U.admin, "select public.admin_set_check($1, 'professional', 'passed', 'laminate', 'tour laminate seen on a video call')", [R]);
    });
    assert.equal((await db.query('select verification::text v from public.profiles where id = $1', [R])).rows[0].v, 'verified');
    assert.equal((await db.query("select count(*)::int n from public.notifications where user_id = $1 and kind = 'verified'", [R])).rows[0].n, 1);
    await as(U.admin, "select public.admin_set_check($1, 'professional', 'removed', null, 'laminate turned out to be borrowed')", [R]);
    assert.equal((await db.query('select verification::text v from public.profiles where id = $1', [R])).rows[0].v, 'unverified', 'badge gone at once');
    await fails(as(R, 'select * from public.member_checks'), /permission denied/);
    await fails(as(R, 'select * from public.admin_member_checks($1)', [R]), /admins only/);
    const rows = await as(U.admin, 'select * from public.admin_member_checks($1)', [R]);
    assert.equal(rows[0].status, 'removed');
    assert.match(rows[0].note, /borrowed/);
  });
  await test('Lifecycle: rollback script restores the old functions (in a transaction, then undone)', async () => {
    const sql = readFileSync(new URL('../../supabase/rollback/20261210_membership_lifecycle_rollback.sql', import.meta.url), 'utf8');
    await db.exec('begin');
    try {
      await db.exec(sql);
      assert.equal((await db.query("select count(*)::int n from pg_trigger where tgname = 'guard_member_status'")).rows[0].n, 0);
      assert.equal((await db.query("select count(*)::int n from pg_proc where proname = 'admin_approve'")).rows[0].n, 0);
    } finally { await db.exec('rollback'); }
  });
}

// ---------------------------------------------------------------- suggest another time
{
  const [a, b, x] = ['00000000-0000-4000-8000-00000000c5e1', '00000000-0000-4000-8000-00000000c5e2', '00000000-0000-4000-8000-00000000c5e3'];
  await db.query("insert into auth.users (id, email) values ($1, 'suggest.a@team.test'), ($2, 'suggest.b@team.test'), ($3, 'suggest.x@team.test')", [a, b, x]);
  await mk(a, 'Sia'); await mk(b, 'Teo'); await mk(x, 'Uma');
  await db.query("update public.profiles set status = 'approved' where id in ($1, $2, $3)", [a, b, x]);
  for (const u of [a, b, x]) await as(u, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [u, day(50), DEN, 'off']);
  await as(a, 'select public.like_member($1)', [b]);
  const mid = (await as(b, 'select public.like_member($1) m', [a]))[0].m;
  assert.ok(mid, 'the two test members match');
  let orig, counter;
  await test('Suggest another time: the receiver answers a plan with a new time; the first becomes countered and the new one points back', async () => {
    orig = (await as(a, "select public.propose_plan($1, $2, 'afternoon', '14:00', 'coffee', 'Corner cafe', null) p", [mid, day(50)]))[0].p;
    const before = (await as(a, "select count(*)::int n from public.notifications where kind = 'plan'"))[0].n;
    counter = (await as(b, "select public.suggest_plan_time($1, $2, 'evening', '19:30', 'drinks', 'Rooftop bar', 'after load-out?') p", [orig, day(50)]))[0].p;
    const rows = await as(a, 'select id, status, replaces, proposer_id, start_time::text t from public.plans where id in ($1, $2)', [orig, counter]);
    const o = rows.find((r) => r.id === orig), c = rows.find((r) => r.id === counter);
    assert.equal(o.status, 'countered'); assert.equal(c.status, 'proposed'); assert.equal(c.replaces, orig); assert.equal(c.proposer_id, b);
    assert.equal(c.t, '19:30:00');
    assert.equal((await as(a, "select count(*)::int n from public.notifications where kind = 'plan'"))[0].n, before + 1, 'the proposer is told');
    assert.deepEqual((await as(b, 'select status from public.plans where id in ($1, $2) order by created_at', [orig, counter])).map((r) => r.status), ['countered', 'proposed'], 'both see the same state');
  });
  await test('Suggest another time: the proposer cannot counter their own plan, and a countered plan cannot be answered again', async () => {
    await fails(as(b, "select public.suggest_plan_time($1, $2, 'morning', null, 'walk', 'River path', null)", [counter, day(50)]), /not allowed/);
    await fails(as(b, "select public.respond_plan($1, 'accepted')", [orig]), /not allowed/);
    await fails(as(a, "select public.respond_plan($1, 'accepted')", [orig]), /not allowed/);
    await fails(as(b, "select public.suggest_plan_time($1, $2, 'morning', null, 'walk', 'River path', null)", [orig, day(50)]), /not allowed/);
  });
  await test('Suggest another time: needs a shared city that day, passes the content filter, and outsiders cannot use it', async () => {
    const p2 = (await as(b, "select public.propose_plan($1, $2, 'morning', null, 'walk', 'River path', null) p", [mid, day(50)]))[0].p;
    await fails(as(a, "select public.suggest_plan_time($1, $2, 'evening', null, 'food', 'Somewhere', null)", [p2, day(51)]), /no shared city/);
    await fails(as(a, "select public.suggest_plan_time($1, $2, 'evening', null, 'food', 'Bar', 'kys')", [p2, day(50)]), /content_blocked/);
    await fails(as(x, "select public.suggest_plan_time($1, $2, 'evening', null, 'food', 'Bar', null)", [p2, day(50)]), /not available/);
    assert.equal((await as(a, 'select status from public.plans where id = $1', [p2]))[0].status, 'proposed', 'failed attempts change nothing');
  });
  await test('Suggest another time: rollback script runs cleanly (in a transaction, then undone)', async () => {
    const sql = readFileSync(new URL('../../supabase/rollback/20261211_plan_suggest_time_rollback.sql', import.meta.url), 'utf8');
    await db.exec('begin');
    try {
      await db.exec(sql);
      assert.equal((await db.query("select count(*)::int n from public.plans where status = 'countered'")).rows[0].n, 0);
      assert.equal((await db.query("select count(*)::int n from pg_proc where proname = 'suggest_plan_time'")).rows[0].n, 0);
      assert.equal((await db.query("select count(*)::int n from pg_proc where proname = 'suggest_plan_time__core'")).rows[0].n, 0, 'the core goes too');
      assert.equal((await db.query("select count(*)::int n from information_schema.columns where table_name = 'plans' and column_name = 'replaces'")).rows[0].n, 0);
    } finally { await db.exec('rollback'); }
  });
  // 31 Dec: W1 may reach production after the emergency pause, which only wraps functions that exist when it is applied.
  const W1 = readFileSync(new URL('../../supabase/migrations/20261211000100_plan_suggest_time.sql', import.meta.url), 'utf8');
  const W1_BACK = readFileSync(new URL('../../supabase/rollback/20261211_plan_suggest_time_rollback.sql', import.meta.url), 'utf8');
  const wrapperSrc = async () => (await db.query("select prosrc from pg_proc where oid = 'public.suggest_plan_time(uuid,date,text,time,text,text,text)'::regprocedure")).rows[0].prosrc;
  await test('Suggest another time: members call a gated wrapper; the body is a core nobody can call directly (31 Dec)', async () => {
    assert.equal((await wrapperSrc()).replace(/\s+/g, ' ').trim(),
      'begin perform public.require_app_access(); return public.suggest_plan_time__core($1, $2, $3, $4, $5, $6, $7); end');
    const priv = (await db.query(`select has_function_privilege('authenticated', 'public.suggest_plan_time__core(uuid,date,text,time,text,text,text)', 'execute') m,
      has_function_privilege('anon', 'public.suggest_plan_time(uuid,date,text,time,text,text,text)', 'execute') s`)).rows[0];
    assert.equal(priv.m, false, 'core locked'); assert.equal(priv.s, false, 'signed out refused');
    await fails(as(x, "select public.suggest_plan_time__core($1, $2, 'evening', null, 'food', 'Bar', null)", [orig, day(50)]), /permission denied/);
  });
  await test('Suggest another time: applied after the emergency pause, it is paused too; its rollback then leaves nothing behind (31 Dec)', async () => {
    await db.exec('begin');
    try {
      // Stand-in for the pause (its own branch): a require_not_paused() that refuses while a flag is set.
      await db.exec(`create table public.w1_pause_flag (on_ boolean); insert into public.w1_pause_flag values (true);
        create or replace function public.require_not_paused() returns void language plpgsql security definer set search_path = public as
        $p$begin if (select on_ from public.w1_pause_flag) then raise exception 'paused for safety' using errcode = '42501'; end if; end$p$;
        grant execute on function public.require_not_paused() to authenticated; grant select on public.w1_pause_flag to authenticated;`);
      await db.exec(W1_BACK);
      await db.exec(W1);   // production order: the pause first, then W1
      assert.match(await wrapperSrc(), /require_app_access\(\); perform public\.require_not_paused\(\); return public\.suggest_plan_time__core/);
      const p3 = (await as(a, "select public.propose_plan($1, $2, 'evening', null, 'food', 'Diner', null) p", [mid, day(50)]))[0].p;
      // A refused call inside a transaction needs a savepoint (PGlite aborts the transaction otherwise).
      await db.exec('savepoint w1');
      await db.exec(`select set_config('request.jwt.claim.sub', '${b}', false); set role authenticated`);
      await fails(db.query("select public.suggest_plan_time($1, $2, 'evening', null, 'drinks', 'Bar', null)", [p3, day(50)]), /paused for safety/);
      await db.exec('rollback to savepoint w1'); await db.exec('reset role');
      await db.exec('update public.w1_pause_flag set on_ = false');
      assert.ok((await as(b, "select public.suggest_plan_time($1, $2, 'evening', null, 'drinks', 'Bar', null) p", [p3, day(50)]))[0].p, 'works once resumed');
      await db.exec(W1);   // a second run keeps the pause check (no plain function over the wrapper)
      assert.match(await wrapperSrc(), /require_not_paused/);
      await db.exec(W1_BACK);
      assert.equal((await db.query("select count(*)::int n from pg_proc where proname like 'suggest_plan_time%'")).rows[0].n, 0);
    } finally { await db.exec('rollback'); }
  });
  await test('Suggest another time: refuses to run where the access gate is not installed (31 Dec)', async () => {
    await db.exec('begin');
    try {
      await db.exec('alter function public.require_app_access() rename to require_app_access_hidden');
      await fails(db.exec(W1), /access gate .* must be applied first/);
    } finally { await db.exec('rollback'); }
  });
}

// ---------------------------------------------------------------- access gate stays on every member function
// Since the private access gate, every member-callable function must check access first. A later migration that
// replaces a gated function with a plain body silently drops the check (the first draft of the plan-accept guards
// did exactly that). These tests load every migration after the gate and check the rule holds for all of them.
{
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261218000100_plan_accept_guards.sql', import.meta.url), 'utf8'));
  const OUTSIDER = '00000000-0000-4000-8000-00000000c0d1';   // waitlisted account from the access-gate tests
  const ungated = async () => (await db.query(`
    select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
      and has_function_privilege('authenticated', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype
      and p.proname not like 'admin\_%' and p.proname not like '%\_\_core'
      and p.proname not in ('is_admin', 'has_app_access', 'require_app_access', 'can_send_in', 'can_view_photo_owner',
                            'search_cities', 'guess_cities')
      and p.prosrc not like '%require_app_access%'
    order by 1`)).rows.map((r) => r.proname);
  await test('Access gate: every member-callable function checks access first, including ones changed after the gate', async () => {
    assert.deepEqual(await ungated(), []);
  });
  await test('Access gate: someone without access cannot answer a plan (respond_plan stays gated after the accept guards)', async () => {
    const plan = (await db.query('select id from public.plans limit 1')).rows[0].id;
    await fails(as(OUTSIDER, "select public.respond_plan($1, 'declined')", [plan]), /private testing/);
    await fails(as(OUTSIDER, 'select public.respond_plan__core($1, $2)', [plan, 'declined']), /permission denied/);
  });
  await test('Plan accept guards: rollback restores the old body and keeps the gate (in a transaction, then undone)', async () => {
    const sql = readFileSync(new URL('../../supabase/rollback/20261218_plan_accept_guards_rollback.sql', import.meta.url), 'utf8');
    await db.exec('begin');
    try {
      await db.exec(sql);
      assert.deepEqual(await ungated(), [], 'still gated after rollback');
      const core = (await db.query("select prosrc from pg_proc where proname = 'respond_plan__core'")).rows[0].prosrc;
      assert.doesNotMatch(core, /no longer in the same city/, 'old body back');
    } finally { await db.exec('rollback'); }
  });
  await test('Plan accept guards: the change and its rollback touch only the core, never the wrapper members call (30 Dec)', async () => {
    // A later check on the wrapper (the emergency pause) must survive W10 being applied or rolled back after it.
    const wrapper = async () => (await db.query("select prosrc from pg_proc where oid = 'public.respond_plan(uuid,text)'::regprocedure")).rows[0].prosrc;
    await db.exec('begin');
    try {
      await db.exec(`create or replace function public.respond_plan(target_plan uuid, new_status text) returns void
        language plpgsql volatile security definer set search_path = public as
        $w$begin perform public.require_app_access(); /* a later check */ perform public.respond_plan__core($1, $2); end$w$`);
      const marked = await wrapper();
      await db.exec(readFileSync(new URL('../../supabase/migrations/20261218000100_plan_accept_guards.sql', import.meta.url), 'utf8'));
      assert.equal(await wrapper(), marked, 'applying W10 leaves the wrapper');
      await db.exec(readFileSync(new URL('../../supabase/rollback/20261218_plan_accept_guards_rollback.sql', import.meta.url), 'utf8'));
      assert.equal(await wrapper(), marked, 'rolling W10 back leaves the wrapper');
    } finally { await db.exec('rollback'); }
  });
}

// ---------------------------------------------------------------- phone push stays gated in production's order (W2, 18 Dec)
{
  const M = (f) => readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), 'utf8');
  const PW2 = '00000000-0000-4000-8000-00000000d1b1';
  await db.query("insert into auth.users (id, email) values ($1, 'phone.order@outsider.test')", [PW2]);
  const gateGaps = async () => ({
    fn: (await db.query("select prosrc from pg_proc where proname = 'register_device_push'")).rows.filter((r) => !r.prosrc.includes('require_app_access')).length,
    policy: (await db.query("select count(*)::int n from pg_policies where tablename = 'device_push_tokens' and policyname = 'private_access_gate' and permissive = 'RESTRICTIVE'")).rows[0].n,
  });
  await test('Phone push in production order: the table and function arriving after the gate are ungated on their own; the companion change gates both', async () => {
    await db.exec('begin');
    try {
      await db.exec(readFileSync(new URL('../../supabase/rollback/20261210_device_push_tokens_rollback.sql', import.meta.url), 'utf8').replace(/^(begin|commit);$/gm, ''));
      await db.exec(M('20261210000100_device_push_tokens.sql'));   // as production would apply it today: after the gate
      assert.deepEqual(await gateGaps(), { fn: 1, policy: 0 }, 'the gap this change closes');
      await db.exec(M('20261218000400_device_push_gate.sql'));
      assert.deepEqual(await gateGaps(), { fn: 0, policy: 1 });   // the refusal itself is checked in the next test
    } finally { await db.exec('rollback'); }
  });
  await test('Phone push on a fresh database: the companion change replaces the wrapper with one gated function, and phones still register', async () => {
    await db.exec(M('20261218000400_device_push_gate.sql'));
    assert.deepEqual(await gateGaps(), { fn: 0, policy: 1 });
    assert.equal((await db.query("select count(*)::int n from pg_proc where proname = 'register_device_push__core'")).rows[0].n, 0);
    await fails(as(PW2, "select public.register_device_push('ExponentPushToken[dddddddddddddddddddddd]', 'ios')"), /private testing/);
    const ok1 = (await db.query("select p.id from public.profiles p where p.removed_at is null and p.status = 'approved' and not exists (select 1 from public.admins a where a.user_id = p.id) limit 1")).rows[0].id;
    await as(ok1, "select public.register_device_push('ExponentPushToken[eeeeeeeeeeeeeeeeeeeeee]', 'android')");
    assert.equal((await as(ok1, 'select token from public.device_push_tokens')).length, 1);
  });
}

// ---------------------------------------------------------------- a phone handed on keeps no one else's notifications (31 Dec, for approval)
{
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261218000500_device_push_release.sql', import.meta.url), 'utf8'));
  const two = (await db.query("select p.id from public.profiles p where p.removed_at is null and p.status = 'approved' and not exists (select 1 from public.admins a where a.user_id = p.id) order by p.id limit 2")).rows.map((r) => r.id);
  const [A, B] = two, T = 'ExponentPushToken[sharedphone00000000000]';
  const rows = async () => (await db.query('select user_id from public.device_push_tokens where token = $1', [T])).rows.map((r) => r.user_id);
  await test('Shared phone: A turns notifications on; the phone is linked to A only', async () => {
    await as(A, `select public.register_device_push('${T}', 'ios')`);
    assert.deepEqual(await rows(), [A]);
  });
  await test('Shared phone: B cannot see or remove A\'s link directly', async () => {
    assert.equal((await as(B, 'select token from public.device_push_tokens where token = $1', [T])).length, 0, 'B sees nothing');
    await as(B, 'delete from public.device_push_tokens where token = $1', [T]);
    assert.deepEqual(await rows(), [A], 'a plain delete by B removes nothing');
  });
  await test('Shared phone: A signs out offline (the link stays); B signs in and the phone is released from A, with nothing added for B', async () => {
    await as(B, `select public.release_device_push('${T}')`);
    assert.deepEqual(await rows(), [], 'A no longer gets notifications on this phone; B was not signed up');
  });
  await test('Shared phone: B turning notifications on later links the phone to B only', async () => {
    await as(A, `select public.register_device_push('${T}', 'ios')`);
    await as(B, `select public.register_device_push('${T}', 'ios')`);
    assert.deepEqual(await rows(), [B]);
  });
  await test('Shared phone: release never removes the caller\'s own link, and ignores a blank token', async () => {
    await as(B, `select public.release_device_push('${T}')`);
    await as(B, "select public.release_device_push('')");
    assert.deepEqual(await rows(), [B]);
  });
  await test('Shared phone: release is behind the access gate, and closed to visitors', async () => {
    await fails(as('00000000-0000-4000-8000-00000000d1b1', `select public.release_device_push('${T}')`), /private testing/);
    await fails(as(null, `select public.release_device_push('${T}')`), /permission denied/);
  });
  await test('Shared phone: rollback removes the function cleanly (in a transaction, then undone)', async () => {
    await db.exec('begin');
    try {
      await db.exec(readFileSync(new URL('../../supabase/rollback/20261218_device_push_release_rollback.sql', import.meta.url), 'utf8'));
      assert.equal((await db.query("select count(*)::int n from pg_proc where proname = 'release_device_push'")).rows[0].n, 0);
    } finally { await db.exec('rollback'); }
  });
  // Aubrey's scenarios, in order (31 Dec): normal sign-out, offline sign-out, B signs in, B turns on, A on a new phone.
  const T2 = 'ExponentPushToken[aNewPhone00000000000000]';
  const owners = async (tok) => (await db.query('select user_id from public.device_push_tokens where token = $1', [tok])).rows.map((r) => r.user_id);
  await test('Shared phone scenarios 1: A signs out normally; the app deletes A\'s own link and it is gone', async () => {
    await db.query('delete from public.device_push_tokens where token in ($1, $2)', [T, T2]);
    await as(A, `select public.register_device_push('${T}', 'ios')`);
    await as(A, 'delete from public.device_push_tokens where token = $1', [T]);   // what disablePush does at sign-out
    assert.deepEqual(await owners(T), []);
  });
  await test('Shared phone scenarios 2\u20133: A signs out offline (the link stays), then B signs in: released, nothing added for B', async () => {
    await as(A, `select public.register_device_push('${T}', 'ios')`);
    assert.deepEqual(await owners(T), [A], 'offline: the delete never reached the server');
    await as(B, `select public.release_device_push('${T}')`);
    assert.deepEqual(await owners(T), []);
  });
  await test('Shared phone scenarios 4: B turns notifications on; the phone is B\'s alone', async () => {
    await as(B, `select public.register_device_push('${T}', 'ios')`);
    assert.deepEqual(await owners(T), [B]);
  });
  await test('Shared phone scenarios 5: A signs in on another phone and turns notifications on; A\'s go there only, B keeps the first phone', async () => {
    await as(A, `select public.release_device_push('${T2}')`);   // every sign-in
    await as(A, `select public.register_device_push('${T2}', 'android')`);
    assert.deepEqual(await owners(T2), [A], 'A\'s new phone');
    assert.deepEqual(await owners(T), [B], 'the first phone stays B\'s');
    const aTokens = (await db.query('select token from public.device_push_tokens where user_id = $1', [A])).rows.map((r) => r.token);
    assert.ok(aTokens.includes(T2) && !aTokens.includes(T), 'nothing of A\'s points at the shared phone');
  });
  await db.query('delete from public.device_push_tokens where token = $1', [T2]);
  await db.query('delete from public.device_push_tokens where token = $1', [T]);
}

// ---------------------------------------------------------------- pilot dashboard counts people in review (W13, 18 Dec)
{
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261218000200_pilot_dashboard_in_review.sql', import.meta.url), 'utf8'));
  await db.exec('alter table auth.users add column if not exists created_at timestamptz not null default now()'); // as in Supabase
  await test('Pilot dashboard: "waiting for approval" counts people in review; admins only', async () => {
    const want = (await db.query("select count(*) filter (where not is_test)::int n from public.profiles where removed_at is null and status in ('in_review', 'pending')")).rows[0].n;
    const d = (await as(U.admin, 'select public.admin_pilot_dashboard() d'))[0].d;
    assert.equal(d.pending.pilot, want);
    const anyone = (await db.query("select id from public.profiles p where not exists (select 1 from public.admins a where a.user_id = p.id) and removed_at is null limit 1")).rows[0].id;
    await fails(as(anyone, 'select public.admin_pilot_dashboard()'), /admins only/);
  });
  await test('Pilot dashboard fix: rollback runs cleanly (in a transaction, then undone)', async () => {
    await db.exec('begin');
    try { await db.exec(readFileSync(new URL('../../supabase/rollback/20261218_pilot_dashboard_in_review_rollback.sql', import.meta.url), 'utf8')); }
    finally { await db.exec('rollback'); }
  });
}

// ---------------------------------------------------------------- access list: people without a profile yet
{
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261218000300_access_audit_no_profile.sql', import.meta.url), 'utf8'));
  const W = '00000000-0000-4000-8000-00000000c0e9';   // signed up, waitlisted, never made a profile
  await db.query("insert into auth.users (id, email) values ($1, 'waiting.one@outsider.test')", [W]);
  await test('Access list: an admin can let in someone who signed up but has no profile yet, and take it back; both logged', async () => {
    assert.equal((await as(U.admin, "select public.admin_grant_access('Waiting.One@outsider.test', 'pilot member, rigger') ok"))[0].ok, true);
    let a = (await db.query("select member_id, note from public.admin_audit where action = 'access_granted' order by id desc limit 1")).rows[0];
    assert.equal(a.member_id, null); assert.match(a.note, /rigger \(waiting\.one@outsider\.test\)/);
    assert.equal((await as(W, 'select public.has_app_access() ok'))[0].ok, true, 'they can now sign in and set up');
    assert.equal((await as(U.admin, "select public.admin_revoke_access('waiting.one@outsider.test', 'changed plans') ok"))[0].ok, true);
    a = (await db.query("select action, note from public.admin_audit where action = 'access_revoked' order by id desc limit 1")).rows[0];
    assert.match(a.note, /changed plans \(waiting\.one@outsider\.test\)/);
    assert.equal((await as(W, 'select public.has_app_access() ok'))[0].ok, false);
  });
  await test('Access list: for someone with a profile the log still links to them (no email in the note)', async () => {
    await as(U.admin, "select public.admin_revoke_access('tester.one@team.test', 'end of window')");
    const a = (await db.query("select member_id, note from public.admin_audit where action = 'access_revoked' order by id desc limit 1")).rows[0];
    assert.ok(a.member_id, 'linked to the member'); assert.equal(a.note, 'end of window');
    await as(U.admin, "select public.admin_grant_access('tester.one@team.test', 'back again')");
  });
  await test('Access list fix: rollback runs cleanly (in a transaction, then undone)', async () => {
    const sql = readFileSync(new URL('../../supabase/rollback/20261218_access_audit_no_profile_rollback.sql', import.meta.url), 'utf8');
    await db.exec('begin');
    try {
      await db.exec(sql);
      assert.doesNotMatch((await db.query("select prosrc from pg_proc where proname = 'admin_grant_access'")).rows[0].prosrc, /public\.profiles p join/);
    } finally { await db.exec('rollback'); }
  });
}

// ---------------------------------------------------------------- phone push tokens (A4, 18 Dec 2026)
{
  const PA = '00000000-0000-4000-8000-00000000d1a1', PB = '00000000-0000-4000-8000-00000000d1a2', PW = '00000000-0000-4000-8000-00000000d1a3';
  await db.query("insert into auth.users (id, email) values ($1, null), ($2, null), ($3, 'phone.waiting@outsider.test')", [PA, PB, PW]);
  await mk(PA, 'Pia'); await mk(PB, 'Pat');
  const TOK = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', TOK2 = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';
  await test('Phone push: a member registers their phone and only they can see or remove it', async () => {
    await as(PA, 'select public.register_device_push($1, $2)', [TOK, 'ios']);
    assert.deepEqual((await as(PA, 'select token, platform from public.device_push_tokens')).map((r) => [r.token, r.platform]), [[TOK, 'ios']]);
    assert.equal((await as(PB, 'select 1 from public.device_push_tokens')).length, 0, 'another member sees nothing');
    await as(PB, 'delete from public.device_push_tokens');
    assert.equal((await db.query('select count(*)::int n from public.device_push_tokens where user_id = $1', [PA])).rows[0].n, 1, 'another member cannot remove it');
    await fails(as(PB, "insert into public.device_push_tokens (user_id, token, platform) values ($1, $2, 'ios')", [PA, TOK2]), /permission denied/);
    await fails(as(PB, 'update public.device_push_tokens set user_id = $1', [PB]), /permission denied/);
  });
  await test('Phone push: registering again refreshes the same row; a phone that changes account moves to the new one', async () => {
    await as(PA, 'select public.register_device_push($1, $2)', [TOK, 'ios']);
    assert.equal((await db.query('select count(*)::int n from public.device_push_tokens where token = $1', [TOK])).rows[0].n, 1);
    await as(PB, 'select public.register_device_push($1, $2)', [TOK, 'ios']);
    const rows = (await db.query('select user_id from public.device_push_tokens where token = $1', [TOK])).rows;
    assert.deepEqual(rows.map((r) => r.user_id), [PB], 'Pia no longer gets pushes on Pat\'s phone');
  });
  await test('Phone push: refuses a malformed token or platform, signed-out visitors and waitlisted accounts', async () => {
    await fails(as(PA, "select public.register_device_push('https://evil.example/x', 'ios')"), /check constraint/);
    await fails(as(PA, 'select public.register_device_push($1, $2)', [TOK2, 'windows']), /check constraint/);
    await fails(as(null, 'select public.register_device_push($1, $2)', [TOK2, 'ios']), /permission denied/);
    await fails(as(PW, 'select public.register_device_push($1, $2)', [TOK2, 'android']), /private testing/);
    assert.equal((await db.query('select count(*)::int n from public.device_push_tokens where token = $1', [TOK2])).rows[0].n, 0);
  });
  await test('Phone push: the phone is forgotten when the account is deleted', async () => {
    await as(PA, 'select public.register_device_push($1, $2)', [TOK2, 'android']);
    await db.query('delete from auth.users where id = $1', [PA]);
    assert.equal((await db.query('select count(*)::int n from public.device_push_tokens where token = $1', [TOK2])).rows[0].n, 0);
  });
}

// ---------------------------------------------------------------- sign-in failure flood cap (S33, 28 Dec 2026)
{
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261228000100_signin_failure_cap.sql', import.meta.url), 'utf8'));
  const n = async (where) => (await db.query(`select count(*)::int n from public.security_events where ${where}`)).rows[0].n;
  const pushed = async () => (await db.query("select count(*)::int n from public.notifications where kind = 'admin_alert' and alert = 'signin_failures'")).rows[0].n;
  const reset = async () => {
    await db.query("delete from public.security_events where kind like 'signin_failure%'");
    await db.query("delete from public.notifications where kind = 'admin_alert' and alert = 'signin_failures'");
  };
  await test('Sign-in failures (S33): 5 for one address still raise one alert, and repeats add no more alert rows', async () => {
    await reset();
    for (let i = 0; i < 4; i++) await db.query("select public.record_signin_failure('Target.Person@gmail.com', 'wrong_code')");
    assert.equal(await pushed(), 0, 'no alert at 4');
    for (let i = 0; i < 6; i++) await db.query("select public.record_signin_failure('target.person@gmail.com', 'wrong_code')");
    assert.equal(await pushed(), 1, 'one pushed alert');
    assert.equal(await n("kind = 'signin_failures_alert'"), 1, 'one alert row for that address, not one per attempt');
    assert.equal(await n("kind = 'signin_failure'"), 10);
    assert.equal(await n("coalesce(email_fp,'') ilike '%gmail%' or coalesce(detail,'') ilike '%gmail%'"), 0, 'no address stored');
  });
  await test('Sign-in failures (S33): a flood from many addresses stores at most 200 in 15 minutes and keeps one alert raised', async () => {
    await reset();
    for (let i = 0; i < 260; i++) await db.query('select public.record_signin_failure($1, $2)', [`flood${i}@example.test`, 'wrong_code']);
    assert.equal(await n("kind = 'signin_failure'"), 200, 'stored failures stop at 200');
    assert.equal(await n("kind = 'signin_failures_alert'"), 1, 'one alert row for the whole flood');
    assert.equal(await pushed(), 1, 'admins alerted once');
    await db.query("update public.security_events set at = now() - interval '16 minutes' where kind like 'signin_failure%'");
    await db.query("select public.record_signin_failure('after.flood@example.test', 'wrong_code')");
    assert.equal(await n("kind = 'signin_failure' and at > now() - interval '1 minute'"), 1, 'recording resumes after the window');
  });
  await test('Sign-in failures (S33): still closed to members and visitors', async () => {
    await fails(as(U.amy, "select public.record_signin_failure('x@y.z', 'wrong_code')"), /permission denied/);
    await fails(as(null, "select public.record_signin_failure('x@y.z', 'wrong_code')"), /permission denied/);
  });
  await test('Sign-in failures (S33): rollback runs cleanly (in a transaction, then undone)', async () => {
    const sql = readFileSync(new URL('../../supabase/rollback/20261228_signin_failure_cap_rollback.sql', import.meta.url), 'utf8');
    await db.exec('begin');
    try {
      await db.exec(sql);
      assert.doesNotMatch((await db.query("select prosrc from pg_proc where proname = 'record_signin_failure'")).rows[0].prosrc, /total >= 200/);
    } finally { await db.exec('rollback'); }
    assert.match((await db.query("select prosrc from pg_proc where proname = 'record_signin_failure'")).rows[0].prosrc, /total >= 200/);
  });
  await reset();
}

// ---------------------------------------------------------------- snooze both ways (31 Dec 2026, for review)
{
  const S = { sky: '00000000-0000-4000-8000-0000000005a1', sol: '00000000-0000-4000-8000-0000000005b1', sam: '00000000-0000-4000-8000-0000000005c1' };
  for (const id of Object.values(S)) await db.query('insert into auth.users (id) values ($1)', [id]);
  for (const [k, id] of Object.entries(S)) {
    await mk(id, k[0].toUpperCase() + k.slice(1));
    await db.query("update public.profiles set status = 'approved' where id = $1", [id]);
  }
  const OMAHA = await city('Omaha');
  for (const id of [S.sky, S.sol]) await as(id, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [id, day(9), OMAHA, 'off']);
  // Sky and Sol match before Sky snoozes.
  await as(S.sky, 'select public.like_member($1)', [S.sol]);
  const mid = (await as(S.sol, 'select public.like_member($1) m', [S.sky]))[0].m;
  const sees = async (viewer, target) => (await as(viewer, 'select id from public.discover_feed(50)')).some((r) => r.id === target);
  const crossesWith = async (viewer, target) => JSON.stringify(await as(viewer, 'select people from public.crossroads()')).includes(target);
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261231000100_snooze_both_ways.sql', import.meta.url), 'utf8'));

  await test('Snooze both ways: before snoozing, Sam and Sky see each other', async () => {
    await as(S.sam, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [S.sam, day(9), OMAHA, 'off']);
    assert.ok(await sees(S.sam, S.sky) && await sees(S.sky, S.sam));
  });
  await test('Snooze both ways: a snoozed member is hidden from others (unchanged)', async () => {
    await as(S.sky, 'update public.profiles set snoozed = true where id = $1', [S.sky]);
    assert.ok(!(await sees(S.sam, S.sky)), 'not in Discover');
    assert.ok(!(await crossesWith(S.sam, S.sky)), 'not in Crossroads');
    await fails(as(S.sam, 'select public.like_member($1)', [S.sky]), /not available/);
  });
  await test('Snooze both ways: a snoozed member sees no one and cannot like (new)', async () => {
    assert.equal((await as(S.sky, 'select id from public.discover_feed(50)')).length, 0, 'Discover is empty');
    assert.ok(!(await crossesWith(S.sky, S.sam)), 'Crossroads shows no one');
    await fails(as(S.sky, 'select public.like_member($1)', [S.sam]), /not available/);
    assert.equal((await as(S.sky, 'select * from public.get_profile_card($1)', [S.sam])).length, 0, 'no new profile cards');
  });
  await test('Snooze both ways: existing matches, chats and profiles stay open both ways', async () => {
    assert.ok((await as(S.sky, 'select match_id from public.my_matches()')).some((r) => r.match_id === mid), 'Sky still has the match');
    assert.ok((await as(S.sol, 'select match_id from public.my_matches()')).some((r) => r.match_id === mid), 'Sol still has the match');
    await as(S.sky, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, 'Taking a break, still here']);
    await as(S.sol, 'insert into public.messages (match_id, body) values ($1, $2)', [mid, 'No problem']);
    assert.equal((await as(S.sky, 'select count(*)::int n from public.messages where match_id = $1', [mid]))[0].n, 2, 'both can read and send');
    assert.equal((await as(S.sol, 'select * from public.get_profile_card($1)', [S.sky])).length, 1, 'the match can still open the profile');
    assert.equal((await as(S.sky, 'select * from public.get_profile_card($1)', [S.sol])).length, 1, 'and the snoozed member can open theirs');
  });
  await test('Snooze both ways: no crossroad alerts to or about a snoozed member', async () => {
    const alerts = async (u) => (await db.query("select count(*)::int n from public.notifications where user_id = $1 and kind = 'crossroad'", [u])).rows[0].n;
    await db.query("delete from public.notifications where kind = 'crossroad' and user_id in ($1, $2)", [S.sky, S.sam]);
    // Sky (snoozed) is on the day first, so Sam arriving is what would alert Sky.
    await as(S.sky, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [S.sky, day(11), OMAHA, 'off']);
    await as(S.sam, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [S.sam, day(11), OMAHA, 'off']);
    assert.equal(await alerts(S.sky), 0, 'the snoozed member is not alerted');
    assert.equal(await alerts(S.sam), 0, 'nobody is alerted about the snoozed member');
  });
  await test('Snooze both ways, direct calls (not the app): every discovery and like pathway refuses a snoozed member', async () => {
    // As if calling the API by hand with Sky's own sign-in, bypassing every screen.
    assert.equal((await as(S.sky, 'select id from public.discover_feed(50)')).length, 0, 'discover_feed');
    assert.equal(JSON.stringify(await as(S.sky, 'select people from public.crossroads()')).includes(S.sam), false, 'crossroads');
    assert.equal((await as(S.sky, 'select * from public.get_profile_card($1)', [S.sam])).length, 0, 'get_profile_card');
    await fails(as(S.sky, 'select public.like_member($1)', [S.sam]), /not available/);
    assert.equal((await as(S.sky, 'select public.can_view_photo_owner($1) v', [S.sam]))[0].v, false, 'photos of someone new (storage rule)');
    assert.equal((await as(S.sky, 'select public.can_view_photo_owner($1) v', [S.sol]))[0].v, true, 'photos of a match stay visible');
    // Tables read directly: only your own rows, snoozed or not.
    for (const [t, col] of [['profiles', 'id'], ['photos', 'user_id'], ['stops', 'user_id'], ['likes', 'liker_id']]) {
      assert.equal((await as(S.sky, `select 1 from public.${t} where ${col} <> $1`, [S.sky])).length, 0, `${t}: nobody else's rows`);
    }
    await fails(as(S.sky, 'insert into public.likes (liker_id, likee_id) values ($1, $2)', [S.sky, S.sam]), /permission denied/);
    await fails(as(S.sky, 'insert into public.matches (user_a, user_b) values ($1, $2)', [S.sam < S.sky ? S.sam : S.sky, S.sam < S.sky ? S.sky : S.sam]), /permission denied/);
  });
  await test('Snooze both ways, direct calls: nobody can reach a snoozed member by hand either', async () => {
    assert.ok(!(await as(S.sam, 'select id from public.discover_feed(50)')).some((r) => r.id === S.sky));
    assert.equal((await as(S.sam, 'select * from public.get_profile_card($1)', [S.sky])).length, 0);
    await fails(as(S.sam, 'select public.like_member($1)', [S.sky]), /not available/);
    assert.equal((await as(S.sam, 'select public.can_view_photo_owner($1) v', [S.sky]))[0].v, false, 'no photos');
    assert.equal((await as(S.sol, 'select public.can_view_photo_owner($1) v', [S.sky]))[0].v, true, 'the match still sees them');
  });
  await test('Snooze both ways: plans keep working with a match during a break', async () => {
    const pid = (await as(S.sol, "select public.propose_plan($1, $2, 'afternoon', '15:00', 'coffee', 'Union Station', null) p", [mid, day(9)]))[0].p;
    await as(S.sky, "select public.respond_plan($1, 'accepted')", [pid]);
    assert.equal((await db.query('select status from public.plans where id = $1', [pid])).rows[0].status, 'accepted');
    const kinds = (await db.query("select kind from public.notifications where user_id in ($1, $2) and match_id = $3", [S.sky, S.sol, mid])).rows.map((r) => r.kind);
    assert.ok(kinds.includes('plan'), 'plan notifications still sent');
    assert.ok(kinds.includes('message'), 'message notifications still sent');
  });
  await test('Snooze both ways: turning snooze off brings everything back, nothing lost', async () => {
    await as(S.sky, 'update public.profiles set snoozed = false where id = $1', [S.sky]);
    assert.ok(await sees(S.sky, S.sam) && await sees(S.sam, S.sky), 'both see each other again');
    assert.ok(await crossesWith(S.sky, S.sam), 'Crossroads is back');
    assert.equal((await as(S.sky, 'select count(*)::int n from public.messages where match_id = $1', [mid]))[0].n, 2, 'chat kept');
  });
  await test('Snooze both ways: rollback restores the one-way rule exactly', async () => {
    const before = (await db.query("select md5(prosrc) f from pg_proc where proname = 'pair_visible'")).rows[0].f;
    await db.exec('begin');
    try {
      await db.exec(readFileSync(new URL('../../supabase/rollback/20261231_snooze_both_ways_rollback.sql', import.meta.url), 'utf8'));
      const src = (await db.query("select prosrc from pg_proc where proname = 'pair_visible'")).rows[0].prosrc;
      assert.doesNotMatch(src, /not v\.snoozed/);
      const orig = readFileSync(new URL('../../supabase/migrations/20261201001100_one_visibility_rule.sql', import.meta.url), 'utf8');
      assert.ok(orig.includes(src.trim().split('\n')[1].trim()), 'the old body is back');
    } finally { await db.exec('rollback'); }
    assert.equal((await db.query("select md5(prosrc) f from pg_proc where proname = 'pair_visible'")).rows[0].f, before);
  });
}

// ---------------------------------------------------------------- phone forgets itself (W2 part 4, 1 Jan 2027)
{
  const mig = '../../supabase/migrations/20270101000200_device_push_forget.sql';
  const PA = '00000000-0000-4000-8000-0000000009a1', PB = '00000000-0000-4000-8000-0000000009b1';
  for (const id of [PA, PB]) { await db.query('insert into auth.users (id) values ($1)', [id]); await mk(id, id === PA ? 'Pia' : 'Pat'); await db.query("update public.profiles set status = 'approved' where id = $1", [id]); }
  const TOK = 'ExponentPushToken[forgetPhoneTest00001]', CODE = 'a'.repeat(64), WRONG = 'b'.repeat(64);
  const rows = async () => (await db.query('select user_id, forget_hash from public.device_push_tokens where token = $1', [TOK])).rows;
  const asAnon = async (sql, params) => { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false); set role anon"); try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); } };
  await db.exec(readFileSync(new URL(mig, import.meta.url), 'utf8'));
  const registerA = async () => { await as(PA, "select public.register_device_push($1, 'ios')", [TOK]); await as(PA, 'select public.set_device_push_forget($1, $2)', [TOK, CODE]); };

  await test('Phone forgets itself: scenario 1, A signs out online: the row is deleted and nothing remains', async () => {
    await registerA(); assert.equal((await rows()).length, 1); assert.ok((await rows())[0].forget_hash && (await rows())[0].forget_hash !== CODE, 'only a fingerprint is stored');
    await as(PA, 'delete from public.device_push_tokens where token = $1', [TOK]);
    assert.equal((await rows()).length, 0);
  });
  await test('Phone forgets itself: scenario 2, A signs out offline, then B signs in: B’s sign-in removes A’s row', async () => {
    await registerA();
    await as(PB, 'select public.release_device_push($1)', [TOK]);
    assert.equal((await rows()).length, 0, 'A’s registration is gone before B can receive anything');
  });
  await test('Phone forgets itself: scenario 3, A signs out offline, nobody signs in: the phone removes it when online, signed out', async () => {
    await registerA();
    await asAnon('select public.forget_device_push($1, $2)', [TOK, WRONG]);
    assert.equal((await rows()).length, 1, 'a wrong code removes nothing');
    await asAnon('select public.forget_device_push($1, $2)', [TOK, 'short']);
    assert.equal((await rows()).length, 1, 'a short code removes nothing');
    await asAnon('select public.forget_device_push($1, $2)', [TOK, CODE]);
    assert.equal((await rows()).length, 0, 'the phone’s own code removes A’s registration with nobody signed in');
  });
  await test('Phone forgets itself: nobody can read rows or set someone else’s code; forgetting reads nothing', async () => {
    await registerA();
    await as(PB, 'select public.set_device_push_forget($1, $2)', [TOK, WRONG]);
    await asAnon('select public.forget_device_push($1, $2)', [TOK, WRONG]);
    assert.equal((await rows()).length, 1, 'B setting a code on A’s row does nothing');
    await fails(asAnon('select * from public.device_push_tokens'), /permission denied/);
    const r = (await asAnon('select public.forget_device_push($1, $2) r', [TOK, WRONG]))[0].r;
    assert.ok(r === null || r === '', 'returns nothing either way');
    await as(PA, 'delete from public.device_push_tokens where token = $1', [TOK]);
  });
  await test('Phone forgets itself: set_device_push_forget is gated; the rollback removes it', async () => {
    assert.ok((await db.query("select prosrc from pg_proc where proname = 'set_device_push_forget'")).rows[0].prosrc.includes('require_app_access'));
    await db.exec(readFileSync(new URL('../../supabase/rollback/20270101_device_push_forget_rollback.sql', import.meta.url), 'utf8'));
    assert.equal((await db.query("select count(*)::int n from pg_proc where proname in ('forget_device_push','set_device_push_forget')")).rows[0].n, 0);
    await db.exec(readFileSync(new URL(mig, import.meta.url), 'utf8'));
  });
}

// ---------------------------------------------------------------- like with a note (1 Jan 2027, PRIVATE PROTOTYPE)
{
  const N = { nia: '00000000-0000-4000-8000-0000000006a1', nate: '00000000-0000-4000-8000-0000000006b1', noor: '00000000-0000-4000-8000-0000000006c1', ned: '00000000-0000-4000-8000-0000000006d1' };
  for (const id of Object.values(N)) await db.query('insert into auth.users (id) values ($1)', [id]);
  for (const [k, id] of Object.entries(N)) {
    await mk(id, k[0].toUpperCase() + k.slice(1));
    await db.query("update public.profiles set status = 'approved' where id = $1", [id]);
  }
  const TULSA = await city('Tulsa');
  for (const id of Object.values(N)) await as(id, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [id, day(6), TULSA, 'off']);
  const notesFor = (u) => as(u, 'select * from public.my_notes()');
  const mig = '../../supabase/migrations/20270101000100_like_with_note.sql';
  await test('Like with a note: not there before the prototype migration', () => fails(as(N.nia, "select public.like_with_note($1, 'Tacos?')", [N.nate]), /like_with_note|does not exist/));
  const fp = async (name) => (await db.query('select md5(prosrc) f from pg_proc where proname = $1', [name])).rows[0]?.f;
  const blockCoreBefore = await fp('block_member__core'), blockWrapBefore = await fp('block_member');
  await db.exec(readFileSync(new URL(mig, import.meta.url), 'utf8'));

  await test('Like with a note: the note reaches the recipient, with the shared day and their city', async () => {
    await as(N.nia, 'select public.like_with_note($1, $2, $3)', [N.nate, 'I know the perfect taco spot in Tulsa. Let me take you.', day(6)]);
    const n = await notesFor(N.nate);
    assert.equal(n.length, 1); assert.equal(n[0].liker_id, N.nia); assert.equal(n[0].note_city, 'Tulsa');
    assert.equal(String(n[0].note_day).slice(0, 10) === day(6) || new Date(n[0].note_day).toISOString().slice(0, 10) === day(6), true);
    assert.equal((await as(N.nate, "select * from public.notifications where kind = 'note'")).length, 1, 'one quiet notification');
  });
  await test('Like with a note: the recipient cannot read the likes table (ordinary likes stay blind)', async () => {
    assert.equal((await as(N.nate, 'select * from public.likes')).length, 0);
    assert.equal((await notesFor(N.nia)).length, 0, 'the sender sees no notes from the recipient');
    assert.ok(!(await notesFor(N.nia)).some((r) => r.liker_id === N.nia), 'the sender never sees their own note as incoming');
  });
  await test('Like with a note: one note per person, no editing after sending', () =>
    fails(as(N.nia, "select public.like_with_note($1, 'Changed my mind, coffee instead?')", [N.nate]), /note_already/));
  await test('Like with a note: a day they do not share is dropped, so it reveals nothing', async () => {
    await as(N.noor, 'select public.like_with_note($1, $2, $3)', [N.nate, 'Your off day sounds like mine.', day(30)]);
    const n = (await notesFor(N.nate)).find((r) => r.liker_id === N.noor);
    assert.equal(n.note_day, null); assert.equal(n.note_city, null);
    assert.equal((await as(N.nate, "select * from public.notifications where kind = 'note' and read_at is null")).length, 1, 'still only one unread note notification');
  });
  await test('Like with a note: empty, too long, contact details and slurs are refused', async () => {
    await fails(as(N.ned, "select public.like_with_note($1, ' ')", [N.nate]), /note_invalid/);
    await fails(as(N.ned, 'select public.like_with_note($1, $2)', [N.nate, 'x'.repeat(141)]), /note_invalid/);
    await fails(as(N.ned, "select public.like_with_note($1, 'Text me 555 123 4567')", [N.nate]), /content_blocked/);
    await fails(as(N.ned, "select public.like_with_note($1, 'add me on snapchat')", [N.nate]), /content_blocked/);
    await fails(as(N.ned, "select public.like_with_note($1, 'kys')", [N.nate]), /content_blocked/);
  });
  await test('Like with a note: no direct writes to the note columns', async () => {
    await fails(as(N.ned, "insert into public.likes (liker_id, likee_id, note) values ($1, $2, 'hi there')", [N.ned, N.nate]), /permission denied/);
    await fails(as(N.nia, "update public.likes set note = 'edited' where liker_id = $1", [N.nia]), /permission denied/);
  });
  await test('Like with a note: passing on the sender hides their note', async () => {
    await as(N.nate, 'select public.pass_member($1)', [N.noor]);
    assert.ok(!(await notesFor(N.nate)).some((r) => r.liker_id === N.noor));
  });
  await test('Like with a note: a block hides it, and blocked people cannot send one', async () => {
    await as(N.ned, 'select public.block_member($1, null, null)', [N.nia]);
    await fails(as(N.nia, "select public.like_with_note($1, 'Hello again')", [N.ned]), /not available/);
  });
  await test('Like with a note: a snoozed member can neither send nor show a note', async () => {
    await as(N.noor, 'update public.profiles set snoozed = true where id = $1', [N.noor]);
    await fails(as(N.noor, "select public.like_with_note($1, 'Quick hello')", [N.ned]), /not available/);
    await as(N.noor, 'update public.profiles set snoozed = false where id = $1', [N.noor]);
  });
  await test('Like with a note: on a match, the note opens the chat from its sender, with no extra message alert', async () => {
    const mid = (await as(N.nate, 'select public.like_member($1) m', [N.nia]))[0].m;
    assert.ok(mid);
    const msgs = await as(N.nate, 'select sender_id, body from public.messages where match_id = $1 order by id', [mid]);
    assert.equal(msgs.length, 1); assert.equal(msgs[0].sender_id, N.nia);
    assert.equal(msgs[0].body, 'I know the perfect taco spot in Tulsa. Let me take you.');
    assert.equal((await as(N.nate, 'select context from public.messages where match_id = $1', [mid]))[0].context, 'off_day', 'the chat knows it replied to the perfect off day');
    await fails(as(N.nate, "insert into public.messages (match_id, body, context) values ($1, 'hi', 'off_day')", [mid]), /permission denied/);
    assert.equal((await as(N.nate, "select * from public.notifications where kind = 'message' and match_id = $1", [mid])).length, 0);
    assert.equal((await as(N.nate, "select * from public.notifications where kind = 'match' and match_id = $1", [mid])).length, 1);
    assert.ok(!(await notesFor(N.nate)).some((r) => r.liker_id === N.nia), 'a matched note leaves the waiting list');
  });
  await test('Like with a note: a note to someone who already liked you matches at once and opens the chat', async () => {
    await as(N.ned, 'select public.like_member($1)', [N.nate]);
    const mid = (await as(N.nate, "select public.like_with_note($1, 'Climbing gym then wings?') m", [N.ned]))[0].m;
    assert.ok(mid);
    const msgs = await as(N.ned, 'select sender_id, body from public.messages where match_id = $1', [mid]);
    assert.equal(msgs.length, 1); assert.equal(msgs[0].sender_id, N.nate);
    assert.equal((await as(N.ned, "select * from public.notifications where kind = 'note'")).length, 0, 'a match, not a note alert');
  });
  await test('Like with a note: ten notes a day at most', async () => {
    const more = [];
    for (let i = 0; i < 10; i++) {
      const id = `00000000-0000-4000-8000-0000000007${String(i).padStart(2, '0')}`;
      await db.query('insert into auth.users (id) values ($1)', [id]); await mk(id, 'Q' + i);
      await db.query("update public.profiles set status = 'approved' where id = $1", [id]);
      await as(id, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [id, day(6), TULSA, 'off']);
      more.push(id);
    }
    const sent = (await db.query('select count(*)::int n from public.likes where liker_id = $1 and note is not null', [N.noor])).rows[0].n;
    for (let i = 0; i < 10 - sent; i++) await as(N.noor, "select public.like_with_note($1, 'Hello from Tulsa')", [more[i]]);
    await fails(as(N.noor, "select public.like_with_note($1, 'One more hello')", [more[9]]), /rate_limited/);
  });
  await test('Like with a note: a report keeps the reported note, after the reporter\'s own words, though the block deletes the like', async () => {
    const R = { rhea: '00000000-0000-4000-8000-0000000006e1', rob: '00000000-0000-4000-8000-0000000006f1', ros: '00000000-0000-4000-8000-0000000006f2' };
    for (const [k, id] of Object.entries(R)) {
      await db.query('insert into auth.users (id) values ($1)', [id]); await mk(id, k[0].toUpperCase() + k.slice(1));
      await db.query("update public.profiles set status = 'approved' where id = $1", [id]);
      await as(id, 'insert into public.stops (user_id, stop_date, city_id, day_type) values ($1, $2, $3, $4)', [id, day(6), TULSA, 'off']);
    }
    await as(R.rhea, "select public.like_with_note($1, 'You look like trouble. Meet me alone after your show.')", [R.rob]);
    await as(R.rob, "select public.block_member($1, 'Made me feel unsafe', 'Creepy note on my profile.')", [R.rhea]);
    const rep = (await db.query('select details from public.reports where reporter_id = $1 and reported_id = $2', [R.rob, R.rhea])).rows;
    assert.equal(rep.length, 1);
    assert.equal(rep[0].details, 'Creepy note on my profile.\n\nTheir note to you (added by Off Day): “You look like trouble. Meet me alone after your show.”');
    assert.equal((await db.query('select count(*)::int n from public.likes where liker_id = $1 and likee_id = $2', [R.rhea, R.rob])).rows[0].n, 0, 'the like itself is gone');
    // No words of their own: the note alone. A block with no report keeps nothing. My own note to them is never added.
    await as(R.rhea, "select public.like_with_note($1, 'Hey there, tacos?')", [R.ros]);
    await as(R.ros, "select public.like_with_note($1, 'My note, not theirs')", [R.rob]);
    await as(R.ros, "select public.block_member($1, 'Spam', '  ')", [R.rhea]);
    assert.equal((await db.query('select details from public.reports where reporter_id = $1', [R.ros])).rows[0].details, 'Their note to you (added by Off Day): “Hey there, tacos?”');
    await as(R.rob, 'select public.block_member($1, null, null)', [R.ros]);
    assert.equal((await db.query('select count(*)::int n from public.reports where reporter_id = $1 and reported_id = $2', [R.rob, R.ros])).rows[0].n, 0);
    // A report with no note is unchanged.
    await as(R.ros, "select public.block_member($1, 'Other', 'Rude in Discover')", [R.rob]);
    assert.equal((await db.query('select details from public.reports where reporter_id = $1 and reported_id = $2', [R.ros, R.rob])).rows[0].details, 'Rude in Discover');
  });
  await test('Like with a note: only block_member\'s inside changes; the access gate\'s wrapper is untouched', async () => {
    assert.ok(blockCoreBefore && blockWrapBefore);
    assert.notEqual(await fp('block_member__core'), blockCoreBefore);
    assert.equal(await fp('block_member'), blockWrapBefore);
    assert.equal((await db.query("select has_function_privilege('authenticated', 'public.block_member__core(uuid, text, text)', 'execute') x")).rows[0].x, false, 'members cannot call the inside directly');
  });
  await test('Like with a note: every new function is behind the access gate', async () => {
    const rows = (await db.query("select proname, prosrc from pg_proc where proname in ('like_with_note', 'my_notes')")).rows;
    assert.equal(rows.length, 2); for (const r of rows) assert.ok(r.prosrc.includes('require_app_access'), r.proname);
  });
  await test('Like with a note: the rollback removes it and leaves matched chats intact', async () => {
    const before = (await db.query('select count(*)::int n from public.messages')).rows[0].n;
    await db.exec(readFileSync(new URL('../../supabase/rollback/20270101_like_with_note_rollback.sql', import.meta.url), 'utf8'));
    assert.equal((await db.query("select count(*)::int n from pg_proc where proname in ('like_with_note','my_notes','on_match_notes')")).rows[0].n, 0);
    assert.equal((await db.query("select count(*)::int n from information_schema.columns where table_name = 'likes' and column_name like 'note%'")).rows[0].n, 0);
    assert.equal((await db.query('select count(*)::int n from public.messages')).rows[0].n, before);
    assert.equal(await fp('block_member__core'), blockCoreBefore, 'block_member is back to its body before the prototype');
    assert.equal(await fp('block_member'), blockWrapBefore);
    await db.exec(readFileSync(new URL(mig, import.meta.url), 'utf8'));   // back on for any later tests
  });
}

// ---------------------------------------------------------------- report
const pass = results.filter((r) => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '\n      ' + r.err}`);
console.log(`\n${pass}/${results.length} privacy tests passed`);
process.exit(pass === results.length ? 0 : 1);
