// W2 release rehearsal (1 Jan 2027, for Aubrey's review; touches nothing real). On a copy of production's assumed
// state, with and without W13a first: apply W2 parts 1-4 in order, check what they add, apply them again (safe to
// repeat), then roll back in reverse and check the database is exactly as before. Run: node tests/db/w2Rehearsal.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const MIG = new URL('../../supabase/migrations/', import.meta.url);
const RB = new URL('../../supabase/rollback/', import.meta.url);
const read = (u) => readFileSync(u, 'utf8').replace(/create extension if not exists pg_net[^;]*;/, '');
const STANDINS = readFileSync(new URL('./seedOrder.test.mjs', import.meta.url), 'utf8').match(/const STANDINS = `([\s\S]*?)`;/)[1];
const W13A = '20261218000300_access_audit_no_profile.sql';
const W2 = ['20261210000100_device_push_tokens.sql', '20261218000400_device_push_gate.sql', '20261218000500_device_push_release.sql', '20270101000200_device_push_forget.sql'];
const ROLLBACK = ['20270101_device_push_forget_rollback.sql', '20261218_device_push_release_rollback.sql', '20261210_device_push_tokens_rollback.sql'];
const HELD = new Set([W13A, ...W2, '20261209000100_pilot_invites_dashboard.sql', '20261209000110_pilot_invites_regate.sql',
  '20261218000200_pilot_dashboard_in_review.sql', '20261228000100_signin_failure_cap.sql', '20261218000100_plan_accept_guards.sql',
  '20261211000100_plan_suggest_time.sql', '20261231000100_snooze_both_ways.sql']);

const snapshot = async (db) => JSON.stringify((await db.query(`
  select 'fn ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') ' || md5(pg_get_functiondef(p.oid)) as x
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f'
  union all select 'col ' || table_name || '.' || column_name || ' ' || data_type from information_schema.columns where table_schema = 'public'
  union all select 'pol ' || tablename || '.' || policyname || ' ' || md5(coalesce(qual, '') || coalesce(with_check, '')) from pg_policies where schemaname = 'public'
  union all select 'grant ' || table_name || ' ' || grantee || ' ' || privilege_type from information_schema.role_table_grants where table_schema = 'public'
  union all select 'exec ' || routine_name || ' ' || grantee from information_schema.role_routine_grants where routine_schema = 'public'
  order by 1`)).rows.map((r) => r.x));

for (const withW13a of [true, false]) {
  const db = new PGlite(); await db.exec(STANDINS); await db.exec("set offday.allow_any_status = 'on'");
  for (const f of readdirSync(MIG).filter((f) => f.endsWith('.sql') && f !== '20261130000200_storage_realtime.sql' && f <= '20261210999999' && !HELD.has(f)).sort())
    await db.exec(read(new URL(f, MIG)));
  if (withW13a) await db.exec(read(new URL(W13A, MIG)));
  const before = await snapshot(db);

  for (const f of W2) await db.exec(read(new URL(f, MIG)));
  const fns = (await db.query("select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'")).rows.map((r) => r.proname);
  for (const f of ['register_device_push', 'release_device_push', 'set_device_push_forget', 'forget_device_push']) assert.ok(fns.includes(f), `${f} added`);
  assert.ok(!fns.includes('register_device_push__core'), 'no ungated copy of register_device_push is left behind');
  const rls = (await db.query("select relrowsecurity from pg_class where relname = 'device_push_tokens'")).rows[0];
  assert.equal(rls?.relrowsecurity, true, 'device_push_tokens has row security on');
  const cols = (await db.query("select column_name from information_schema.columns where table_name = 'device_push_tokens' order by 1")).rows.map((r) => r.column_name);
  assert.deepEqual(cols, ['created_at', 'forget_hash', 'id', 'last_seen', 'platform', 'token', 'user_id'], 'only the token, platform, owner, times and code fingerprint are stored');
  const anon = (await db.query("select routine_name from information_schema.role_routine_grants where routine_schema = 'public' and grantee = 'anon' and routine_name like '%device_push%'")).rows.map((r) => r.routine_name);
  assert.deepEqual([...new Set(anon)].sort(), ['forget_device_push'], 'signed-out callers can reach only forget_device_push');
  const after = await snapshot(db);

  for (const f of W2) await db.exec(read(new URL(f, MIG)));
  assert.equal(await snapshot(db), after, 'applying W2 a second time changes nothing');

  for (const f of ROLLBACK) await db.exec(read(new URL(f, RB)));
  const back = await snapshot(db);
  if (back !== before) {
    const a = new Set(JSON.parse(before)), b = new Set(JSON.parse(back));
    console.log('left after rollback:', [...b].filter((x) => !a.has(x)), 'missing after rollback:', [...a].filter((x) => !b.has(x)));
  }
  assert.equal(back, before, 'rollback returns the database exactly to its state before W2');
  console.log(`w2Rehearsal (${withW13a ? 'after W13a' : 'without W13a'}): apply, reapply and rollback all clean`);
}

// The five release files, run as Aubrey would run them: preflight all true, apply, verify all true, apply refused a
// second time (already recorded), rollback, verify-rollback all true. Also: the apply file's bodies are the migrations.
{
  const REL = new URL('../../supabase/release/W2/', import.meta.url);
  const apply = readFileSync(new URL('2-apply-CHANGES-PRODUCTION.sql', REL), 'utf8');
  for (const f of W2) assert.ok(apply.includes(readFileSync(new URL(f, MIG), 'utf8')), `${f} is in the apply file byte for byte`);
  const db = new PGlite(); await db.exec(STANDINS); await db.exec("set offday.allow_any_status = 'on'");
  await db.exec('create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, name text)');
  for (const f of readdirSync(MIG).filter((f) => f.endsWith('.sql') && f !== '20261130000200_storage_realtime.sql' && f <= '20261210999999' && !HELD.has(f)).sort())
    await db.exec(read(new URL(f, MIG)));
  const allTrue = async (file) => {
    const row = (await db.query(readFileSync(new URL(file, REL), 'utf8'))).rows[0];
    const bad = Object.entries(row).filter(([, v]) => v !== true).map(([k]) => k);
    assert.deepEqual(bad, [], `${file}: every check true`);
  };
  const before = await snapshot(db);
  await allTrue('1-preflight-READ-ONLY.sql');
  await db.exec(apply);
  await allTrue('3-verify-after-READ-ONLY.sql');
  await assert.rejects(db.exec(apply), 'a second apply is refused (the versions are already recorded) and changes nothing');
  await db.exec('rollback');   // the refused transaction is ended, as the SQL editor does
  await allTrue('3-verify-after-READ-ONLY.sql');
  await db.exec(readFileSync(new URL('4-rollback-CHANGES-PRODUCTION.sql', REL), 'utf8'));
  await allTrue('5-verify-rollback-READ-ONLY.sql');
  assert.equal(await snapshot(db), before, 'after the release rollback the database is exactly as before');
  await allTrue('1-preflight-READ-ONLY.sql');
  console.log('w2Rehearsal (release files): preflight, apply, verify, rollback, verify-rollback all as expected');
}
