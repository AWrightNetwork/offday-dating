'use client';
import { reviewOrder, type Ask, type Member } from './types';

// Interim labels until the new admin screen (membership lifecycle v2). Work checks are recorded with evidence there.
const STATUS_LABEL: Record<string, string> = { profile_setup: 'Profile setup', in_review: 'In review', pending: 'In review', approved: 'Approved', suspended: 'Suspended', rejected: 'Declined', removed: 'Removed' };

/** Everyone not removed: waiting for review first. Work details here are private and never shown to members. */
export default function MemberTable({ members, ask, setMember }: {
  members: Member[]; ask: Ask; setMember: (id: string, status?: string, verification?: string, why?: string) => void;
}) {
  return (
    <>
      <h2>Members ({members.length})</h2>
      <div style={{ overflowX: 'auto' }}>
        <table className="admin" data-table="members">
          <thead><tr><th>Member</th><th>Work (private)</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {[...members].sort(reviewOrder).map((m) => (
              <tr key={m.id} data-member={m.id}>
                <td><b>{m.first_name}</b>, {m.age}<br /><small>{m.role_title}</small>{m.open_reports > 0 && <><br /><small style={{ color: 'var(--warn)' }}>{m.open_reports} open report(s)</small></>}</td>
                <td><small>{m.tour_name || '—'}<br />{m.company || '—'}</small></td>
                <td><small>{STATUS_LABEL[m.status] ?? m.status}<br />{m.verification === 'verified' ? 'Work checked' : 'No work check'}</small></td>
                <td className="stack">
                  {(m.status === 'in_review' || m.status === 'pending') && <>
                    <button className="btn small" onClick={() => setMember(m.id, 'approved')}>Approve</button>
                    <button className="btn small ghost" onClick={() => ask('changes', m.id, m.first_name)}>Ask for changes</button>
                    <button className="btn small danger" onClick={() => ask('decline', m.id, m.first_name)}>Decline</button>
                  </>}
                  {m.status === 'suspended' && <button className="btn small" onClick={() => setMember(m.id, 'approved', undefined, 'Reinstated after review')}>Reinstate</button>}
                  {m.status === 'approved' && <button className="btn small danger" onClick={() => ask('suspend', m.id, m.first_name)}>Suspend</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
