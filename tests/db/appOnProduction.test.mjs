// What the app calls that production doesn't have yet (1 Jan 2027, after build 19 on Aubrey's phone showed the
// notifications card coming back: "Turn on" silently failed because phone registration isn't in production).
// Builds production's assumed state (everything up to 20261210999999 except the held changes, as in the
// production-order checks), lists every database function and table the app and website call, and fails if any
// missing one isn't listed below with how the app handles it. A new feature that depends on a held change has to
// say what members see until that change is live. Run: node tests/db/appOnProduction.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const MIG = new URL('../../supabase/migrations/', import.meta.url);
const read = (f) => readFileSync(new URL(f, MIG), 'utf8').replace(/create extension if not exists pg_net[^;]*;/, '');
const STANDINS = readFileSync(new URL('./seedOrder.test.mjs', import.meta.url), 'utf8').match(/const STANDINS = `([\s\S]*?)`;/)[1];
// Held for production (approved sequence), and the 9 Dec pilot tools (status unknown until the preflight): treat as absent.
const HELD = new Set(['20261218000300_access_audit_no_profile.sql', '20261210000100_device_push_tokens.sql', '20261218000400_device_push_gate.sql',
  '20261218000500_device_push_release.sql', '20270101000200_device_push_forget.sql', '20261209000100_pilot_invites_dashboard.sql', '20261209000110_pilot_invites_regate.sql',
  '20261218000200_pilot_dashboard_in_review.sql', '20261228000100_signin_failure_cap.sql', '20261218000100_plan_accept_guards.sql',
  '20261211000100_plan_suggest_time.sql', '20261231000100_snooze_both_ways.sql',
  '20270101000100_like_with_note.sql']);  // like-note branch only (private, approved as a wave-1 candidate 1 Jan)
// Missing in production today, and what members see until the held change is live. Each entry names text that must be
// in the code, so the handling can't quietly disappear.
const HANDLED = {
  register_device_push: { file: 'mobile/src/lib/push.ts', must: "if (error) return 'waiting'", why: 'W2: "Turn on" records the yes, says "We’re finishing setup on our side", stops asking, and retries on launch and return' },
  release_device_push: { file: 'mobile/src/lib/push.ts', must: 'release_device_push', why: 'W2 part 3: best effort on sign-in, no message' },
  device_push_tokens: { file: 'mobile/src/lib/push.ts', must: '/* best effort */', why: 'W2: removing this phone on sign-out is best effort' },
  set_device_push_forget: { file: 'mobile/src/lib/push.ts', must: 'if (!fe) await AsyncStorage.setItem(FORGET_KEY', why: 'W2 part 4: only after a registration succeeds, so never reached until W2 is live' },
  forget_device_push: { file: 'mobile/src/lib/push.ts', must: '/* best effort; tried again later */', why: 'W2 part 4: only with a saved code, which needs W2' },
  // Like with a note (private branch like-note): never in a production-backed build until its migration is live. Until then
  // Discover and profiles show no incoming notes, and sending a note fails with the ordinary "didn't send" line.
  my_notes: { file: 'mobile/src/app/people/[id].tsx', must: "supabase.rpc('my_notes').then(({ data, error }) => { if (!error)", why: 'Like with a note (private): no incoming notes shown; Discover and profiles work as today' },
  like_with_note: { file: 'mobile/src/components/NoteSheet.tsx', must: "'That did not send. Try again.'", why: 'Like with a note (private): Send fails with "That did not send"; so the branch must not reach a production-backed build' },
  suggest_plan_time: { file: 'mobile/src/components/PlanSheet.tsx', must: 'Suggesting another time isn', why: 'W1: explains and offers Can’t make it + a new plan' },
};

const src = (dir) => readdirSync(new URL(`../../${dir}/`, import.meta.url), { recursive: true }).filter((f) => /\.(tsx?|mjs)$/.test(f))
  .map((f) => readFileSync(new URL(`../../${dir}/${f}`, import.meta.url), 'utf8')).join('\n');
const code = [src('mobile/src'), src('app'), src('components'), src('lib')].join('\n');
const rpcs = [...new Set([...code.matchAll(/rpc\('([a-z_]+)'/g)].map((m) => m[1]))].sort();
const tables = [...new Set([...code.matchAll(/from\('([a-z_]+)'\)/g)].map((m) => m[1]))].sort();

const db = new PGlite(); await db.exec(STANDINS); await db.exec("set offday.allow_any_status = 'on'");
for (const f of readdirSync(MIG).filter((f) => f.endsWith('.sql') && f !== '20261130000200_storage_realtime.sql' && f <= '20261210999999' && !HELD.has(f)).sort())
  await db.exec(read(f));
const have = new Set((await db.query("select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'")).rows.map((r) => r.proname));
const haveT = new Set((await db.query("select table_name from information_schema.tables where table_schema in ('public')")).rows.map((r) => r.table_name));
// Storage buckets are reached as from('photos') on storage too; both exist in production.
const missing = [...rpcs.filter((r) => !have.has(r)), ...tables.filter((t) => !haveT.has(t) && !['photos'].includes(t))];
// Admin pages on the website (the 9 Dec pilot tools, W13) aren't live: the website release waits on those packages.
const adminOnly = missing.filter((m) => m.startsWith('admin_') && !HANDLED[m]);
const unhandled = missing.filter((m) => !HANDLED[m] && !adminOnly.includes(m));
assert.deepEqual(unhandled, [], `called by the app or website but missing in production, with no handling listed: ${unhandled.join(', ')}`);
for (const m of missing.filter((x) => HANDLED[x])) assert.ok(readFileSync(new URL(`../../${HANDLED[m].file}`, import.meta.url), 'utf8').includes(HANDLED[m].must), `${m}: handling in ${HANDLED[m].file} is gone`);
console.log(`appOnProduction: ${rpcs.length} functions and ${tables.length} tables checked. Missing in production, handled in the app: ${missing.filter((m) => HANDLED[m]).map((m) => `${m} (${HANDLED[m].why.split(':')[0]})`).join(', ') || 'none'}. Website admin only, waiting on its packages: ${adminOnly.length}.`);
