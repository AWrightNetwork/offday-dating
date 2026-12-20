import assert from 'node:assert/strict';
import { unreadChats, NOT_UNREAD_KINDS } from '../../lib/unread.ts';

// iPhone QA #21 (20 Dec): an unanswered "Did you meet?" kept a dot on the chat (and the badge) for good.
assert.deepEqual([...NOT_UNREAD_KINDS], ['checkin']);
assert.deepEqual([...unreadChats([{ match_id: 'a', kind: 'checkin' }])], [], 'a check-in question alone is not unread');
assert.deepEqual([...unreadChats([
  { match_id: 'a', kind: 'checkin' }, { match_id: 'a', kind: 'message' },
  { match_id: 'b', kind: 'plan' }, { match_id: 'b', kind: 'message' }, { match_id: 'c', kind: 'match' },
  { match_id: null, kind: 'approved' },
])].sort(), ['a', 'b', 'c'], 'one per chat; messages, plans and new matches count; notices without a chat never do');
assert.equal(unreadChats(null).size, 0);
assert.equal(unreadChats(undefined).size, 0);
console.log('unread: all checks passed');
