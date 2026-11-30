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
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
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

// ---------------------------------------------------------------- report
const pass = results.filter((r) => r.ok).length;
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '\n      ' + r.err}`);
console.log(`\n${pass}/${results.length} privacy tests passed`);
process.exit(pass === results.length ? 0 : 1);
