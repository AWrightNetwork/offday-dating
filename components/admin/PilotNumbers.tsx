'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Stats = { days: number; overlaps: number; accepted_plans: number; both_yes: number; one_yes_one_no: number;
  both_no: number; one_answer_yes: number; one_answer_no: number; no_answers: number };

/**
 * The pilot's main number: how many crossings became real meetings (last 30 days). Totals only, no names.
 * "Confirmed" = both said yes. Unanswered plans are shown separately and never counted as "did not meet".
 */
export default function PilotNumbers() {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => { createClient().rpc('admin_pilot_stats', { days: 30 }).then(({ data }) => setS((data as Stats) ?? null)); }, []);
  if (!s) return null;
  const per100 = (n: number) => (s.overlaps ? Math.round((n / s.overlaps) * 1000) / 10 : null);
  const confirmed = per100(s.both_yes), likely = per100(s.both_yes + s.one_answer_yes);
  const cells: [string, number][] = [
    ['Crossings', s.overlaps], ['Accepted plans (past)', s.accepted_plans], ['Both said they met', s.both_yes],
    ['One yes, one no', s.one_yes_one_no], ['Both said no', s.both_no], ['Only one answered: yes', s.one_answer_yes],
    ['Only one answered: no', s.one_answer_no], ['No answers yet', s.no_answers],
  ];
  return (
    <>
      <h2>Pilot numbers</h2>
      <p className="meta">Last {s.days} days. Crossings are pairs who can see each other, in the same city on the same date.
        Plans count once their date has passed. Unanswered plans are not counted as missed meetings.</p>
      <div className="pilot-grid">
        {cells.map(([k, v]) => <div key={k} className="pilot-cell"><b>{v}</b><span>{k}</span></div>)}
      </div>
      <p className="pilot-rate">{confirmed === null ? 'No crossings yet.'
        : <>Confirmed meetings per 100 crossings: <b>{confirmed}</b> (including one-sided yes: {likely})</>}</p>
    </>
  );
}
