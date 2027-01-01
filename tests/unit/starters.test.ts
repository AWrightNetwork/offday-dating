import assert from 'node:assert/strict';
import { starters, freeShareText } from '../../lib/starters.ts';

const both = { date: '2026-12-10', city: 'Denver', my_day: 'off', their_day: 'off' };
const s1 = starters(both, 'Sleep in, then the best tacos in town. Also coffee.');
assert.equal(s1.length, 3);
assert.equal(s1[0], "We're both off in Denver on Thursday. Any plans yet?");
assert.equal(s1[2], '"Sleep in, then the best tacos in town" — tell me more.');

const theirs = starters({ ...both, my_day: 'show' }, null);
assert.equal(theirs[0], "I hear you're off in Denver on Thursday. Got a go-to spot there?");
assert.equal(theirs.length, 3);

const working = starters({ ...both, my_day: 'show', their_day: 'show' }, null);
assert.match(working[0], /both in Denver on Thursday/);

const none = starters(undefined, null);
assert.deepEqual(none, ['What does a perfect off day look like for you?', "Where's the best place you've ended up for work?"]);

const long = starters(undefined, 'x'.repeat(200));
assert.ok(!long.some((x) => x.includes('xxxxx')), 'a long bio line is never quoted whole');
assert.equal(long[0], 'Your perfect off day sounds good. What’s the first stop?', 'it gets a question about it instead');

assert.equal(freeShareText('Maya', 'Thursday 7pm', 'Union Station'),
  'Heads up: I’m meeting Maya from Off Day Thursday 7pm at Union Station. I’ll text you when I’m home safe. If you can’t reach me, check on me.'.replace('I’m meeting', "I'm meeting"));
assert.equal(freeShareText('Maya', '', ''), "Heads up: I'm meeting Maya from Off Day. I’ll text you when I’m home safe. If you can’t reach me, check on me.");

// Longer written answers (required from 31 Dec) still give an opener, and we never ask what they've already written.
{
  const a = starters(undefined, 'Sleep till ten, find the diner the locals swear by, then a long walk somewhere I’ve never been.');
  assert.equal(a[0], '"Sleep till ten" — tell me more.');
  assert.ok(!a.includes('What does a perfect off day look like for you?'));
  const b = starters(undefined, 'Honestly I just want to find somewhere quiet where nobody needs anything from me for a whole afternoon');
  assert.equal(b[0], 'Your perfect off day sounds good. What’s the first stop?');
  assert.ok(starters(undefined, null).includes('What does a perfect off day look like for you?'), 'still asked when there is none');
}
console.log('starters: all checks passed');
