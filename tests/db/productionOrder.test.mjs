// Production-order checks for the pending database changes (29 Dec 2026).
// Production received migrations in a different order from the test backends: the private access gate
// (20261210000300) is live, the 9 Dec pilot-tools change may not be. This file builds production's assumed
// state from the repository (everything up to 20261210000510 except the pending changes and 9 Dec),
// then applies each pending change in the approved sequence and checks, after every step:
//   1. every function a signed-in user can call is still gated, admin-only or a listed helper;
//   2. each change's rollback returns the schema exactly to the state before that change;
//   3. an account that is not on the access list cannot use member functions or read member tables,
//      even if its profile is marked approved (the "invite bypass" case), and cannot redeem an invite.
// Run: node tests/db/productionOrder.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const MIG = new URL('../../supabase/migrations/', import.meta.url);
const RB = new URL('../../supabase/rollback/', import.meta.url);
const read = (base, f) => readFileSync(new URL(f, base), 'utf8').replace(/create extension if not exists pg_net[^;]*;/, '');
const D9 = ['20261209000100_pilot_invites_dashboard.sql', '20261209000110_pilot_invites_regate.sql'];
const STEPS = [ // the approved sequence, one window each
  { name: 'W13a access', files: ['20261218000300_access_audit_no_profile.sql'], rollback: '20261218_access_audit_no_profile_rollback.sql' },
  { name: 'W2 phone push', files: ['20261210000100_device_push_tokens.sql', '20261218000400_device_push_gate.sql'], rollback: '20261210_device_push_tokens_rollback.sql' },
  // Proposed amendment (31 Dec): the shared-phone release joins the W2 window as its third file; undone before the other two.
  { name: 'W2 part 3 shared-phone release', files: ['20261218000500_device_push_release.sql'], rollback: '20261218_device_push_release_rollback.sql' },
  // Approved 1 Jan: W2 part 4 (a phone forgets itself after an offline sign-out); same window, undone before part 3.
  { name: 'W2 part 4 device forget code', files: ['20270101000200_device_push_forget.sql'], rollback: '20270101_device_push_forget_rollback.sql' },
  { name: '9 Dec pilot tools', files: D9, rollback: '20261209_pilot_invites_rollback.sql' },
  { name: 'W13b dashboard', files: ['20261218000200_pilot_dashboard_in_review.sql'], rollback: '20261218_pilot_dashboard_in_review_rollback.sql' },
  { name: 'W20 sign-in cap', files: ['20261228000100_signin_failure_cap.sql'], rollback: '20261228_signin_failure_cap_rollback.sql' },
  { name: 'W10 plan guards', files: ['20261218000100_plan_accept_guards.sql'], rollback: '20261218_plan_accept_guards_rollback.sql' },
  { name: 'W1 suggest time', files: ['20261211000100_plan_suggest_time.sql'], rollback: '20261211_plan_suggest_time_rollback.sql' },
  // Approved as behaviour 31 Dec, database change for review: its own window, after the six (Production release plan to follow).
  { name: 'Snooze both ways', files: ['20261231000100_snooze_both_ways.sql'], rollback: '20261231_snooze_both_ways_rollback.sql' },
];
const PENDING = new Set([...STEPS.flatMap(s => s.files)]);
const STANDINS = readFileSync(new URL('./seedOrder.test.mjs', import.meta.url), 'utf8').match(/const STANDINS = `([\s\S]*?)`;/)[1];
// forget_device_push (W2 part 4): callable signed out by design; deletes only the row its own code unlocks, reads nothing.
const EXEMPT = ['is_admin', 'has_app_access', 'can_send_in', 'can_view_photo_owner', 'search_cities', 'guess_cities', 'forget_device_push'];
const TEAM = '00000000-0000-4000-8000-0000000a0001', OUT = '00000000-0000-4000-8000-0000000a0002';

async function production() {
  const db = new PGlite(); await db.exec(STANDINS); await db.exec("set offday.allow_any_status = 'on'");
  const files = readdirSync(MIG).filter(f => f.endsWith('.sql') && f !== '20261130000200_storage_realtime.sql'
    && f <= '20261210999999' && !PENDING.has(f)).sort();
  for (const f of files) await db.exec(read(MIG, f));
  await db.exec(`insert into auth.users (id, email) values ('${TEAM}', 'team@team.test'), ('${OUT}', 'someone@outsider.test');
    insert into public.app_access (email, note) values ('team@team.test', 'test team');`);
  return db;
}
const ungated = async db => (await db.query(`select p.proname, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')`)).rows
  .filter(r => !EXEMPT.includes(r.proname) && !r.prosrc.includes('require_app_access') && !(r.proname.startsWith('admin_') && r.prosrc.includes('is_admin()')))
  .map(r => r.proname).sort();
const schema = async db => JSON.stringify((await db.query(`
  select 'f ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') ' || md5(p.prosrc) || ' ' || p.prosecdef
         || ' ' || has_function_privilege('authenticated', p.oid, 'execute') x
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
  union all select 'c ' || table_name || '.' || column_name || ' ' || data_type from information_schema.columns where table_schema = 'public'
  union all select 'p ' || tablename || '.' || policyname from pg_policies where schemaname = 'public'
  order by 1`)).rows.map(r => r.x));
async function as(db, user, sql) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated`);
  try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
}
async function refused(p) { try { await p; return false; } catch (e) { return /private testing|42501|permission denied/i.test(e.message) || e.code === '42501'; } }

let failed = 0;
const test = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n     ', e.message.split('\n')[0]); } };

const db = await production();
await test('production as it stands: every signed-in function is gated', async () => assert.deepEqual(await ungated(db), []));

// The finding: the 9 Dec file on its own, applied after the gate, replaces the gate's wrapper on redeem_invite.
await test('9 Dec file alone after the gate leaves redeem_invite ungated (why the follow-up file exists)', async () => {
  const probe = await production(); await probe.exec(read(MIG, D9[0]));
  assert.deepEqual(await ungated(probe), ['redeem_invite']);
});

const before = [];
for (const s of STEPS) {
  before.push(await schema(db));
  await test(`${s.name}: applies in production order`, async () => { for (const f of s.files) await db.exec(read(MIG, f)); });
  await test(`${s.name}: every signed-in function still gated afterwards`, async () => assert.deepEqual(await ungated(db), []));
}

// The access gate, after the whole sequence: an account not on the list, even marked approved, gets nothing.
await db.exec(`insert into public.profiles (id, first_name, birth_date, mode, terms_version, status)
  values ('${OUT}', 'Outsider', '1990-01-01', 'both', '2026-11-30', 'approved');
  insert into public.invites (code, max_uses) values ('opencode1', 5);`);
await test('not on the access list, profile approved: refused by redeem_invite', async () => assert.ok(await refused(as(db, OUT, `select public.redeem_invite('opencode1')`))));
await test('not on the access list, profile approved: refused by member functions', async () => {
  for (const q of [`select * from public.discover_feed()`, `select * from public.my_matches()`, `select public.my_route_count()`])
    assert.ok(await refused(as(db, OUT, q)), q);
});
await test('not on the access list, profile approved: reads nothing from member tables, not even its own profile', async () => {
  for (const t of ['profiles', 'stops', 'photos', 'matches', 'messages', 'likes'])
    if ((await db.query(`select to_regclass('public.${t}') r`)).rows[0].r) assert.equal((await as(db, OUT, `select 1 from public.${t}`)).length, 0, t);
});
await test('invite left unused by the refused attempt', async () => assert.equal((await db.query(`select uses from public.invites where code = 'opencode1'`)).rows[0].uses, 0));

// Rollback verification: undo newest first; each must restore the exact schema from before that change.
for (let i = STEPS.length - 1; i >= 0; i--) {
  const s = STEPS[i];
  await test(`${s.name}: rollback restores the schema exactly`, async () => {
    await db.exec(read(RB, s.rollback));
    const now = JSON.parse(await schema(db)), was = JSON.parse(before[i]);
    const extra = now.filter(x => !was.includes(x)), gone = was.filter(x => !now.includes(x));
    if (extra.length || gone.length) { console.log("   extra:", extra.map(x=>x.slice(0,110))); console.log("   gone: ", gone.map(x=>x.slice(0,110))); } assert.deepEqual({ extra, gone }, { extra: [], gone: [] });
  });
  await test(`${s.name}: still gated after its rollback`, async () => assert.deepEqual(await ungated(db), []));
}

// Test backends run 9 Dec before the gate: the follow-up file must change nothing there.
await test('follow-up file does nothing where the gate already wrapped redeem_invite', async () => {
  const t = new PGlite(); await t.exec(STANDINS); await t.exec("set offday.allow_any_status = 'on'");
  for (const f of readdirSync(MIG).filter(f => f.endsWith('.sql') && f !== '20261130000200_storage_realtime.sql' && f <= '20261210999999' && f !== D9[1]).sort()) await t.exec(read(MIG, f));
  const s1 = await schema(t); await t.exec(read(MIG, D9[1])); assert.equal(await schema(t), s1);
});
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
