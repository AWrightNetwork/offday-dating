'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Stats = { days: number; overlaps: number; accepted_plans: number; plans_answered: number;
  met_both_said_yes: number; met_one_said_yes: number; did_not_meet: number };

/** The pilot's main number: how many crossings became real meetings (last 30 days). Totals only, no names. */
export default function PilotNumbers() {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => { createClient().rpc('admin_pilot_stats', { days: 30 }).then(({ data }) => setS((data as Stats) ?? null)); }, []);
  if (!s) return null;
  const met = s.met_both_said_yes + s.met_one_said_yes;
  const rate = s.overlaps ? Math.round((met / s.overlaps) * 1000) / 10 : null;
  const cells: [string, number | string][] = [
    ['Crossings', s.overlaps], ['Accepted plans', s.accepted_plans], ['Plans answered', s.plans_answered],
    ['Met (both said yes)', s.met_both_said_yes], ['Met (one said yes)', s.met_one_said_yes], ['Did not meet', s.did_not_meet],
  ];
  return (
    <>
      <h2>Pilot numbers</h2>
      <p className="meta">Last {s.days} days. Crossings are pairs who can see each other, in the same city on the same date.</p>
      <div className="pilot-grid">
        {cells.map(([k, v]) => <div key={k} className="pilot-cell"><b>{v}</b><span>{k}</span></div>)}
      </div>
      <p className="pilot-rate">{rate === null ? 'No crossings yet.' : <>Meetings per 100 crossings: <b>{rate}</b></>}</p>
    </>
  );
}
