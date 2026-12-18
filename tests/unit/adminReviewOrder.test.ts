// Admin member list: people waiting for a decision come first (the database orders by the retired 'pending' only).
import { strict as assert } from 'node:assert';
import { reviewOrder } from '../../components/admin/types.ts';

const m = (name: string, status: string, created_at: string) => ({ name, status, created_at });
const rows = [
  m('old member', 'approved', '2026-12-01T10:00:00+00:00'),
  m('new member', 'approved', '2026-12-17T10:00:00+00:00'),
  m('early applicant', 'in_review', '2026-12-02T10:00:00+00:00'),
  m('setting up', 'profile_setup', '2026-12-18T09:00:00+00:00'),
  m('late applicant', 'in_review', '2026-12-16T10:00:00+00:00'),
  m('legacy', 'pending', '2026-12-10T10:00:00+00:00'),
  m('declined', 'rejected', '2026-12-15T10:00:00+00:00'),
];
const order = [...rows].sort(reviewOrder).map((r) => r.name);
assert.deepEqual(order.slice(0, 3), ['late applicant', 'legacy', 'early applicant'], 'waiting for review first, newest first');
assert.deepEqual(order.slice(3), ['setting up', 'new member', 'declined', 'old member'], 'everyone else after, newest first');
// Mixed time-zone offsets still compare by time, not text.
assert.ok(reviewOrder(m('a', 'approved', '2026-12-18T01:00:00-08:00'), m('b', 'approved', '2026-12-18T08:30:00+00:00')) < 0, 'compares instants');
console.log('adminReviewOrder: all checks passed');
