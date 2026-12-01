'use client';
import type { Ask, Member } from './types';

/** Everyone not removed: pending first. Work details here are private and never shown to members. */
export default function MemberTable({ members, ask, setMember }: {
  members: Member[]; ask: Ask; setMember: (id: string, status?: string, verification?: string, why?: string) => void;
}) {
  return (
    <>
      <h2>Members ({members.length})</h2>
      <div style={{ overflowX: 'auto' }}>
        <table className="admin">
          <thead><tr><th>Member</th><th>Work (private)</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td><b>{m.first_name}</b>, {m.age}<br /><small>{m.role_title}</small>{m.open_reports > 0 && <><br /><small style={{ color: 'var(--warn)' }}>{m.open_reports} open report(s)</small></>}</td>
                <td><small>{m.tour_name || '—'}<br />{m.company || '—'}</small></td>
                <td><small>{m.status}<br />{m.verification}</small></td>
                <td className="stack">
                  {m.status === 'pending' && <button className="btn small" onClick={() => setMember(m.id, 'approved')}>Approve</button>}
                  {m.status === 'suspended' && <button className="btn small" onClick={() => setMember(m.id, 'approved', undefined, 'Reinstated after review')}>Reinstate</button>}
                  {m.verification !== 'verified' && <button className="btn small ghost" onClick={() => setMember(m.id, undefined, 'verified')}>Mark verified</button>}
                  {m.status !== 'suspended' && <button className="btn small danger" onClick={() => ask('suspend', m.id, m.first_name)}>Suspend</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
