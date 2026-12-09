'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Row = { id: string; first_name: string; status: string; is_test: boolean; photos: number; has_department: boolean;
  has_home_base: boolean; has_bio: boolean; upcoming_stops: number; invite_code: string | null; invited_as: string | null };

const tick = (ok: boolean, label: string) => <span className={ok ? 'ready' : 'missing'}>{ok ? '✓' : '·'} {label}</span>;

/** Who is ready to approve (profile complete and dates added), how they were invited, and which accounts are tests. */
export default function PilotMembers({ onChanged }: { onChanged: (m: string) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const load = useCallback(() => { createClient().rpc('admin_pilot_members').then(({ data }) => setRows((data ?? []) as Row[])); }, []);
  useEffect(() => { load(); }, [load]);
  const setTest = async (r: Row) => {
    const { error } = await createClient().rpc('admin_set_test_account', { target: r.id, test: !r.is_test });
    onChanged(error ? 'Could not change that. Try again.' : r.is_test ? `${r.first_name} now counts as a pilot member.` : `${r.first_name} marked as a test account.`);
    load();
  };
  if (rows.length === 0) return null;
  return (
    <>
      <h2>Pilot readiness</h2>
      <p className="meta">Approve people once their profile is complete and they&apos;ve added dates: overlap is what the pilot needs.
        Mark your own and other test accounts as tests so they don&apos;t count as pilot activity.</p>
      <div style={{ overflowX: 'auto' }}>
        <table className="admin">
          <thead><tr><th>Member</th><th>Profile</th><th>Dates</th><th>Test</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.is_test ? 'is-test' : ''}>
                <td><b>{r.first_name}</b><br /><small>{r.status}</small>{r.invited_as && <><br /><small className="meta">Invited: {r.invited_as}</small></>}</td>
                <td className="readiness"><small>{tick(r.photos > 0, 'Photo')}{tick(r.has_department, 'Work')}{tick(r.has_home_base, 'Home base')}{tick(r.has_bio, 'Bio')}</small></td>
                <td><small>{r.upcoming_stops > 0 ? `${r.upcoming_stops} upcoming` : <span className="missing">None yet</span>}</small></td>
                <td><button className={`btn small ${r.is_test ? '' : 'ghost'}`} onClick={() => setTest(r)}>{r.is_test ? 'Test' : 'Mark test'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
