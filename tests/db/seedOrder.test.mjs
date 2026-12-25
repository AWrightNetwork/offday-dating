// The test backend must hold the same reference data as production.
//
// Production got supabase/seed.sql's rows right after the core schema, before every later migration. The test
// backend (supabase start / db reset, used by the e2e and native journeys) runs EVERY migration first and the seed
// last. A migration that edits seeded rows (renames a role, marks cities featured) therefore finds nothing on the
// test backend, and tests pass against data production doesn't have. That hid two retired role names and the main
// cities for weeks (S24, S25, 24 Dec).
//
// This test builds both databases from the real files, in both orders, and compares every table the seed writes.
// A future migration that changes seeded rows fails here until seed.sql replays it at its end.
// Run: npm run test:seed-order (also part of npm run test:db)
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const MIG = new URL('../../supabase/migrations/', import.meta.url);
const SEED = readFileSync(new URL('../../supabase/seed.sql', import.meta.url), 'utf8');
// Needs Supabase's storage and realtime services, which PGlite doesn't have; it touches no seeded table.
const SKIP = new Set(['20261130000200_storage_realtime.sql']);
const files = readdirSync(MIG).filter((f) => f.endsWith('.sql') && !SKIP.has(f)).sort();
const CORE = '20261130000100_core_schema.sql';
assert.equal(files[0], CORE, 'the core schema is the first migration');

const STANDINS = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  create schema vault;
  create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
  create function vault.create_secret(secret text, name text, description text default null) returns uuid language sql as
    $$ insert into vault.decrypted_secrets values (name, secret); select gen_random_uuid() $$;
  create schema if not exists net; create table net.calls (url text, body jsonb);
  create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
    language sql as $$ insert into net.calls values (url, body) returning 1::bigint $$;
`;
const migration = (f) => readFileSync(new URL(f, MIG), 'utf8').replace(/create extension if not exists pg_net[^;]*;/, '');

async function build(order) {
  const db = new PGlite();
  await db.exec(STANDINS);
  await db.exec("set offday.allow_any_status = 'on'");
  for (const step of order) {
    try { await db.exec(step === 'seed' ? SEED : migration(step)); }
    catch (e) { throw new Error(`${step}: ${e.message}`); }
  }
  return db;
}

// Every table the seed writes to, read from the seed itself, so a new seeded table is covered without editing this.
const seeded = [...new Set([...SEED.matchAll(/insert\s+into\s+public\.(\w+)/gi)].map((m) => m[1]))];

// A table's rows, without generated keys and timestamps (they depend on insertion order, not on meaning).
// Columns pointing at another row by its generated id (cities.metro_id) are compared by that row's name instead.
async function snapshot(db, table) {
  const cols = (await db.query(
    `select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1 order by column_name`, [table])).rows;
  const keep = cols.filter((c) => c.column_name !== 'id' && !/_at$/.test(c.column_name) && !/_id$/.test(c.column_name));
  const refs = cols.filter((c) => /_id$/.test(c.column_name));
  const sel = [...keep.map((c) => `t.${c.column_name}::text as ${c.column_name}`),
    ...refs.map((c) => `(select r.name from public.${table} r where r.id = t.${c.column_name})::text as ${c.column_name}`)];
  const rows = (await db.query(`select ${sel.join(', ')} from public.${table} t`)).rows;
  return rows.map((r) => JSON.stringify(r)).sort();
}

const results = [];
async function test(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, err: e.message }); }
}

const rest = files.slice(1);
const production = await build([CORE, 'seed', ...rest]);   // seed rows arrived before the later migrations
const testBackend = await build([CORE, ...rest, 'seed']);   // supabase start / db reset

await test('The seed writes to the reference tables this test compares', () => {
  for (const t of ['cities', 'role_categories']) assert.ok(seeded.includes(t), t);
});
for (const table of seeded) {
  await test(`The test backend's ${table} match production's, row for row`, async () => {
    const [p, t] = [await snapshot(production, table), await snapshot(testBackend, table)];
    const onlyProd = p.filter((r) => !t.includes(r)), onlyTest = t.filter((r) => !p.includes(r));
    assert.ok(p.length > 0, 'production has rows');
    assert.deepEqual({ onlyProd: onlyProd.slice(0, 5), onlyTest: onlyTest.slice(0, 5), counts: [onlyProd.length, onlyTest.length] },
      { onlyProd: [], onlyTest: [], counts: [0, 0] },
      `${table} differs: replay the migration's change at the end of supabase/seed.sql`);
    assert.deepEqual(t, p, `${table}: same rows, same number of each`);
  });
}
// The guard must actually catch the trap: without the seed's replay block, the 24 Dec gap comes back.
await test('Without the seed\'s replay block the test backend differs again (this test would catch S24/S25)', async () => {
  const cut = SEED.lastIndexOf('do $$');
  assert.ok(cut > 0, 'the seed ends with its replay block');
  const db = new PGlite();
  await db.exec(STANDINS);
  await db.exec("set offday.allow_any_status = 'on'");
  for (const f of [CORE, ...rest]) await db.exec(migration(f));
  await db.exec(SEED.slice(0, cut));
  const [p, t] = [await snapshot(production, 'role_categories'), await snapshot(db, 'role_categories')];
  assert.notDeepEqual(t, p, 'roles differ without the replay');
  const [pc, tc] = [await snapshot(production, 'cities'), await snapshot(db, 'cities')];
  assert.notDeepEqual(tc, pc, 'cities differ without the replay');
});

for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : `\n    ${r.err}`}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} seed-order checks passed`);
if (failed) process.exit(1);
