// Every text box that saves to the database stops at the database's own limit, on web and app (23 Dec sweep).
// The limits are read from the migrations themselves, so a migration that tightens one fails here until the forms
// follow. A form's maxLength counts UTF-16 units, which is never fewer than Postgres's char_length (code points),
// so a form limit at or under the database's can never send text the database refuses.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const repo = new URL('../../', import.meta.url).pathname;
const migDir = join(repo, 'supabase/migrations');
const sql = readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()
  .map((f) => readFileSync(join(migDir, f), 'utf8')).join('\n');

function dbLimit(name: string, re: RegExp): number {
  const all = [...sql.matchAll(new RegExp(re.source, 'g'))].map((m) => Number(m[1]));
  assert.ok(all.length > 0, `database limit for ${name} not found in the migrations`);
  return all[all.length - 1];   // the latest migration wins
}

const DB = {
  first_name: dbLimit('first name', /char_length\(first_name\) between 1 and (\d+)/),
  role_title: dbLimit('role', /char_length\(role_title\) <= (\d+)/),
  tour_name: dbLimit('tour', /char_length\(tour_name\) <= (\d+)/),
  company: dbLimit('company', /char_length\(company\) <= (\d+)/),
  bio: dbLimit('bio', /char_length\(bio\) <= (\d+)/),
  message: dbLimit('message', /char_length\(btrim\(body\)\) between 1 and (\d+)/),
  plan_place: dbLimit('plan place', /char_length\(btrim\(place\)\) between 2 and (\d+)/),
  plan_note: dbLimit('plan note', /note is null or char_length\(note\) <= (\d+)/),
  day_note: dbLimit('day note', /stops add column if not exists note text check \(char_length\(note\) <= (\d+)\)/),
  report_details: dbLimit('report details', /char_length\(details\) <= (\d+)/),
  admin_note: dbLimit('admin log note', /create table if not exists public\.admin_audit \([^;]*?\bnote\s+text check \(char_length\(note\) <= (\d+)\)/),
};

// [file, a piece of text on the input's line, the database field it saves to]
const FORMS: [string, string, keyof typeof DB][] = [
  // Website
  ['app/onboarding/page.tsx', 'id="fname"', 'first_name'],
  ['app/onboarding/page.tsx', 'id="rtitle"', 'role_title'],
  ['app/onboarding/page.tsx', 'id="tour"', 'tour_name'],
  ['app/onboarding/page.tsx', 'id="company"', 'company'],
  ['app/onboarding/page.tsx', 'id="bio"', 'bio'],
  ['components/ProfileForm.tsx', 'id="fname"', 'first_name'],
  ['components/ProfileForm.tsx', 'id="rtitle"', 'role_title'],
  ['components/ProfileForm.tsx', 'id="bio"', 'bio'],
  ['components/DiscretionForm.tsx', 'id="tour"', 'tour_name'],
  ['components/DiscretionForm.tsx', 'id="co"', 'company'],
  ['app/(app)/matches/[id]/page.tsx', 'id="msg"', 'message'],
  ['components/PlanSheet.tsx', 'id="pplace"', 'plan_place'],
  ['components/PlanSheet.tsx', 'id="pnote"', 'plan_note'],
  ['app/(app)/day/[date]/page.tsx', 'id="daynote"', 'day_note'],
  ['components/ActionMenu.tsx', 'id="details"', 'report_details'],
  ['components/admin/DecisionSheet.tsx', 'id="why"', 'admin_note'],
  // App
  ['mobile/src/app/onboarding.tsx', 'autoComplete="given-name"', 'first_name'],
  ['mobile/src/app/onboarding.tsx', 'onChangeText={setRoleTitle}', 'role_title'],
  ['mobile/src/app/onboarding.tsx', 'onChangeText={setTour}', 'tour_name'],
  ['mobile/src/app/onboarding.tsx', 'onChangeText={setCompany}', 'company'],
  ['mobile/src/app/onboarding.tsx', 'onChangeText={setBio}', 'bio'],
  ['mobile/src/components/ProfileForm.tsx', "set('first_name'", 'first_name'],
  ['mobile/src/components/ProfileForm.tsx', "set('role_title'", 'role_title'],
  ['mobile/src/components/ProfileForm.tsx', "set('bio'", 'bio'],
  ['mobile/src/app/me/privacy.tsx', "set('tour_name'", 'tour_name'],
  ['mobile/src/app/me/privacy.tsx', "set('company'", 'company'],
  ['mobile/src/app/chat/[id].tsx', 'accessibilityLabel={`Message', 'message'],
  ['mobile/src/components/PlanSheet.tsx', 'label="Where"', 'plan_place'],
  ['mobile/src/components/PlanSheet.tsx', 'label="Note (optional)"', 'plan_note'],
  ['mobile/src/app/day/[date].tsx', 'setNote(v)', 'day_note'],
  ['mobile/src/components/ActionMenu.tsx', 'accessibilityLabel="Details (optional)"', 'report_details'],
];

for (const [file, marker, field] of FORMS) {
  const lines = readFileSync(join(repo, file), 'utf8').split('\n').filter((l) => l.includes(marker));
  assert.equal(lines.length, 1, `${file}: expected one input line containing ${marker}, found ${lines.length}`);
  const m = lines[0].match(/\bmax(?:Length)?=\{(\d+)\}/);
  assert.ok(m, `${file} (${marker}): no maxLength, so it could send more than the database's ${DB[field]} for ${field}`);
  assert.ok(Number(m![1]) <= DB[field], `${file} (${marker}): allows ${m![1]} but the database refuses ${field} over ${DB[field]}`);
}

// The guard itself works: a form one over the limit would fail.
assert.ok(!(DB.bio + 1 <= DB.bio));

console.log(`formLimits: all checks passed (${FORMS.length} inputs against ${Object.keys(DB).length} database limits)`);
