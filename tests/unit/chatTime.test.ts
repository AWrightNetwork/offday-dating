import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatDay, chatTime, chatStamps } from '../../lib/chatTime';

const now = new Date('2026-12-19T20:00:00Z');   // Sat Dec 19, noon in Los Angeles
const LA = 'America/Los_Angeles';
test('days and times in the reader’s zone', () => {
  assert.equal(chatDay('2026-12-19T17:00:00Z', now, LA), 'Today');
  assert.equal(chatDay('2026-12-19T05:00:00Z', now, LA), 'Yesterday', '9pm Friday in LA');
  assert.equal(chatDay('2026-12-15T20:00:00Z', now, LA), 'Tue, Dec 15');
  assert.equal(chatTime('2026-12-19T22:05:00Z', LA), '2:05 PM');
});
test('a divider when the day changes; a time before each pause of 10+ minutes', () => {
  const s = chatStamps([
    { at: '2026-12-18T20:00:00Z', from: 'a' },
    { at: '2026-12-19T17:00:00Z', from: 'a' },
    { at: '2026-12-19T17:03:00Z', from: 'a' },
    { at: '2026-12-19T17:04:00Z', from: 'b' },
    { at: '2026-12-19T17:30:00Z', from: 'b' },
    { at: '2026-12-19T17:31:00Z', from: null },   // a plan card: dividers yes, time no
  ], now, LA);
  assert.deepEqual(s.map((x) => x.day), ['Yesterday', 'Today', null, null, null, null]);
  assert.deepEqual(s.map((x) => x.time), ['12:00 PM', null, null, '9:04 AM', '9:30 AM', null], 'alternating messages a minute apart share one time; a plan card after the last message doesn\u2019t hide it');
});
