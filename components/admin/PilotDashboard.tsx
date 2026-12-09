'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ROWS, counts, share, type Dashboard } from '@/lib/pilotDashboard';

/**
 * The pilot dashboard: totals only, no names. Every measure is split into genuine pilot activity and test
 * activity. Anything that involves a test account counts as test.
 */
export default function PilotDashboard() {
  const [d, setD] = useState<Dashboard | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    createClient().rpc('admin_pilot_dashboard').then(({ data, error }) => {
      if (error) setErr('Could not load the dashboard.'); else setD(data as Dashboard);
    });
  }, []);
  if (err) return <p className="meta">{err}</p>;
  if (!d) return null;
  const accepted = counts(d, 'plans_accepted').pilot;
  const met = counts(d, 'meetings_confirmed').pilot;
  let group = '';
  return (
    <>
      <h2>Pilot dashboard</h2>
      <p className="meta">Since {d.since}. Test accounts are counted separately; anything involving one counts as test.
        {d.no_profile > 0 && <> {d.no_profile} signed up but haven&apos;t made a profile yet.</>}</p>
      <div style={{ overflowX: 'auto' }}>
        <table className="admin pilot-table">
          <thead><tr><th>Measure</th><th className="num">Pilot</th><th className="num">Test</th></tr></thead>
          <tbody>
            {ROWS.map((r) => {
              const c = counts(d, r.key);
              const head = r.group !== group ? (group = r.group) : null;
              return [
                head && <tr key={`g-${head}`} className="pilot-group"><td colSpan={3}>{head}</td></tr>,
                <tr key={r.key}>
                  <td><b>{r.label}</b><br /><small className="meta">{r.help}</small></td>
                  <td className="num"><b>{c.pilot}</b></td>
                  <td className="num test-col">{c.test}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className="pilot-rate">{share(met, accepted) === null ? 'No accepted plans yet.'
        : <>Accepted plans that became confirmed meetings (pilot, same period): <b>{share(met, accepted)}</b></>}</p>
    </>
  );
}
