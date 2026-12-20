// Guards for the defects found in the product review (19 Dec), on the web and in the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { respondError } from '../../lib/planErrors';

const read = (f: string) => readFileSync(f, 'utf8');
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []; });

test('answering a plan shows the database’s reason (W10’s messages reach people)', () => {
  assert.equal(respondError('You’re no longer in the same city that day. Suggest another time.'), 'You’re no longer in the same city that day. Suggest another time.');
  assert.equal(respondError('That day has passed.'), 'That day has passed.');
  for (const f of ['components/PlanCard.tsx', 'mobile/src/components/PlanCard.tsx']) {
    const src = read(f);
    const body = src.slice(src.indexOf('async function respond('), src.indexOf('async function respond(') + 400);
    assert.match(body, /setMsg\(respondError\(error\.message\)\)/, `${f}: respond() must use respondError`);
  }
});

test('the Messages dot and the app badge count only notifications about a match', () => {
  for (const f of ['components/TabBar.tsx', 'mobile/src/components/TabBar.tsx']) {
    assert.match(read(f), /select\('match_id, kind'\)\.is\('read_at', null\)\.not\('match_id', 'is', null\)/, `${f}: unread = conversations with an unread notification`);
    assert.match(read(f), /unreadChats\(/, `${f}: counted by lib/unread (an open check-in question is not unread)`);
    assert.doesNotMatch(read(f), /not\('kind', 'in'/, `${f}: approval and work-check notices are never marked read`);
  }
  assert.match(read('mobile/src/components/TabBar.tsx'), /setBadgeCountAsync\(n\)/, 'the app icon badge follows the unread count');
  assert.match(read('app/api/push/dispatch/route.ts'), /\.is\('read_at', null\)\.not\('match_id', 'is', null\);\n  const count = unreadChats\(/, 'pushed badge = the same count');
});

test('every match moment shows the other person’s photo', () => {
  for (const f of [...files('app'), ...files('mobile/src')]) {
    for (const m of read(f).matchAll(/<MatchScreen\b[\s\S]*?\/>/g)) {
      assert.match(m[0], /\bphoto(Path)?=\{/, `${f}: pass photo or photoPath to MatchScreen`);
    }
  }
});
