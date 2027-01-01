// "My perfect off day" is required in setup, at least 20 characters, with examples; editable any time;
// members who joined before see a gentle nudge in Me and keep full access (31 Dec). Web and app the same.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OFF_DAY_MIN, OFF_DAY_EXAMPLES, offDayOk, offDayHint, offDaySaveOk } from '../../lib/offDay';

assert.equal(OFF_DAY_MIN, 20);
assert.equal(offDayOk(''), false); assert.equal(offDayOk(null), false);
assert.equal(offDayOk('x'.repeat(19)), false); assert.equal(offDayOk('x'.repeat(20)), true);
assert.equal(offDayOk('   ' + 'x'.repeat(19) + '   '), false, 'spaces do not count');
assert.equal(offDayHint('Long walks'), '10 more characters to go.');
assert.equal(offDayHint('x'.repeat(19)), '1 more character to go.');
assert.ok(offDayHint('').includes('at least 20 characters'));
assert.equal(offDayHint('Long walks and the best tacos in town.'), 'Looks good. You can change it any time.');
for (const x of OFF_DAY_EXAMPLES) assert.ok(offDayOk(x) && !/crew/i.test(x), 'each example meets the rule and avoids "crew"');

// Editing: a written one can change but not be emptied or shortened; someone who never wrote one can save other changes.
const good = 'Coffee, a long walk and a show.';
assert.equal(offDaySaveOk(good, 'Sleep in and find tacos downtown.'), true);
assert.equal(offDaySaveOk(good, ''), false, 'cannot remove it');
assert.equal(offDaySaveOk(good, 'Tacos'), false, 'cannot shorten below 20');
assert.equal(offDaySaveOk(null, ''), true, 'an older member without one can still save');
assert.equal(offDaySaveOk(null, 'Tacos'), false, 'but not save a too-short one');

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
for (const [name, p] of [['web setup', 'app/onboarding/page.tsx'], ['app setup', 'mobile/src/app/onboarding.tsx']] as const) {
  const t = read(p);
  assert.ok(t.includes("'Your off day'] as const"), `${name}: the progress label names the step`);
  assert.ok(t.includes('disabled={!offDayOk(bio)}'), `${name}: Finish waits for 20 characters`);
  assert.ok(/toPayoff\([^)]*\) \{\n(?:[^\n]*\n)?[^\n]*offDayOk\(bio\)/.test(t), `${name}: and the save refuses a short one`);
  assert.ok(t.includes('offDayExamples(ideas).map') && t.includes('More ideas'), `${name}: shows the examples, three at a time`);
  assert.ok(t.includes('offDayHint(bio)'), `${name}: live hint`);
}
for (const [name, p] of [['web editor', 'components/ProfileForm.tsx'], ['app editor', 'mobile/src/components/ProfileForm.tsx']] as const) {
  const t = read(p);
  assert.ok(t.includes('offDaySaveOk(initial.bio, v.bio)') && t.includes('offDayHint(v.bio)'), `${name}: same rule when editing`);
}
for (const [name, p] of [['web Me', 'components/MeHero.tsx'], ['app Me', 'mobile/src/app/settings.tsx']] as const) {
  const t = read(p);
  assert.ok(t.includes('!offDayOk(card.bio)') && t.includes('Add your perfect off day') && t.includes('Write yours'), `${name}: the gentle nudge`);
}
import { offDayExamples, offDayQuoteSize, OFF_DAY_MAX } from '../../lib/offDay';
assert.equal(new Set([...offDayExamples(0), ...offDayExamples(1)]).size, 6, 'two pages show all six');
assert.deepEqual(offDayExamples(2), offDayExamples(0));
for (const x of OFF_DAY_EXAMPLES) assert.ok(x.length <= OFF_DAY_MAX);
assert.deepEqual(offDayQuoteSize('x'.repeat(80)), [27, 35]);
assert.deepEqual(offDayQuoteSize('x'.repeat(180)), [23, 31]);
assert.deepEqual(offDayQuoteSize('x'.repeat(400)), [20, 28], 'a long older answer is set smaller');
for (const p of ['app/onboarding/page.tsx', 'mobile/src/app/onboarding.tsx', 'components/ProfileForm.tsx', 'mobile/src/components/ProfileForm.tsx'])
  assert.ok(read(p).includes(`maxLength={${OFF_DAY_MAX}}`), `${p}: the box stops at ${OFF_DAY_MAX}`);
console.log('offDayPrompt: all checks passed');
