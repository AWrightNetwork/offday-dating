import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { YES_TO, YES_MAX, sharedYes, ideaLine, yesLabel, planIdea } from '../../lib/yesTo';
assert.equal(YES_TO.length, 40, 'forty choices'); assert.equal(YES_MAX, 5);
assert.equal(new Set(YES_TO.map((x) => x.key)).size, 40, 'unique keys');
for (const x of YES_TO) { assert.ok(!/crew|nightcap|hotel bar|brewery|winery/i.test(x.label), x.label); assert.ok(x.label.length <= 40, x.label); }
assert.ok(YES_TO.some((x) => /alcohol-free/i.test(x.label)) && YES_TO.some((x) => /mocktail/i.test(x.label)), 'alcohol-free choices');
assert.deepEqual(sharedYes(['record_shops', 'tacos', 'gone'], ['tacos', 'record_shops']), ['tacos', 'record_shops']);
assert.deepEqual(sharedYes(null, ['tacos']), []);
assert.equal(ideaLine([], { level: 'none' }), null, 'nothing shared, no line');
assert.equal(ideaLine(['record_shops'], { level: 'same_day', city: 'Denver', day: 'Sat, Jan 9' }), 'You’d both say yes to record shops, Sat, Jan 9 in Denver.');
assert.equal(ideaLine(['record_shops', 'tacos'], { level: 'same_city', city: 'Denver', mine: 'Jan 9', theirs: 'Jan 12' }), 'You’d both say yes to record shops and 1 more. You’re in Denver Jan 9; they’re there Jan 12.');
assert.equal(ideaLine(['museums'], { level: 'none' }), 'You’d both say yes to museums.', 'level 3 implies no travel');
assert.equal(yesLabel('nope'), null);
// The database list matches this one exactly.
const sql = readFileSync(new URL('../../supabase/migrations/20270102000100_say_yes_to.sql', import.meta.url), 'utf8');
const keys = [...sql.matchAll(/\('([a-z_]+)'\)/g)].map((m) => m[1]);
assert.deepEqual(new Set(keys), new Set(YES_TO.map((x) => x.key)), 'database keys = app keys');
assert.deepEqual(planIdea('tacos'), { kind: 'food', note: 'Tacos wherever we are' });
assert.deepEqual(planIdea('record_shops'), { kind: 'other', note: 'Record shops' });
assert.equal(planIdea('mocktails')?.kind, 'other', 'alcohol-free picks never become "Drinks"');
assert.equal(planIdea('nope'), null);
console.log('yesTo: all checks passed');
