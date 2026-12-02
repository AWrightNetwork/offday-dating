'use client';
import { useEffect, useRef } from 'react';
import { buzz } from '@/lib/feedback';
import type { Ask, Report } from './types';
import { when } from './types';

const LEVEL = { 1: 'Level 1 · Serious harm', 2: 'Level 2 · Harm online', 3: 'Level 3 · Integrity' } as const;

function dueLabel(r: Report) {
  if (r.first_look_at) return { text: 'First look done', late: false };
  const ms = new Date(r.due_at).getTime() - Date.now();
  const h = Math.round(Math.abs(ms) / 36e5);
  if (ms < 0) return { text: `First look overdue by ${h || '<1'}h`, late: true };
  return { text: `First look due in ${h || '<1'}h`, late: h < 3 };
}

/** Open reports, most urgent first, each with its deadline and the actions the playbook allows. */
export default function ReportQueue({ reports, ask, startReview }: { reports: Report[]; ask: Ask; startReview: (r: Report) => void }) {
  const urgent = reports.filter((r) => r.level === 1).length;
  // One urgent-alert buzz when a new urgent report appears in the queue (not on every refresh).
  const seen = useRef(0);
  useEffect(() => { if (urgent > seen.current) buzz('alert'); seen.current = urgent; }, [urgent]);
  return (
    <>
      <h2>Reports to review ({reports.length}){urgent > 0 && <span className="lvl l1" style={{ marginLeft: 8 }}>{urgent} urgent</span>}</h2>
      {reports.length === 0 ? <p className="meta">Nothing waiting.</p> : reports.map((r) => {
        const due = dueLabel(r);
        const who = r.reported_name ?? 'Deleted member';
        return (
          <article className={`rcard l${r.level}`} key={r.id}>
            <div className="rcard-top">
              <span className={`lvl l${r.level}`}>{LEVEL[r.level]}</span>
              <span className={due.late ? 'due late' : 'due'}>{due.text}</span>
            </div>
            <div className="rcard-who"><b>About {who}</b>
              {r.reported_removed ? <span className="rchip bad">Removed</span>
                : r.reported_status === 'suspended' ? <span className="rchip bad">Suspended</span>
                : r.reported_on_hold ? <span className="rchip warn">On safety hold</span> : null}
            </div>
            <div className="rcard-reason">{r.reason}</div>
            {r.details && <p className="rcard-details">{r.details}</p>}
            <p className="meta">
              From {r.reporter_name ?? 'a deleted member'} · {when(r.created_at)} · {r.had_match ? 'They had matched' : 'They had not matched'}
              {r.other_reports > 0 && <> · <b style={{ color: 'var(--warn)' }}>{r.other_reports} other report{r.other_reports === 1 ? '' : 's'} about {who}</b></>}
              {r.status === 'reviewing' && <> · In review</>}
            </p>
            <div className="rcard-actions">
              {!r.first_look_at && <button className="btn small" onClick={() => startReview(r)}>Start review</button>}
              {r.reported_id && !r.reported_removed && r.reported_status !== 'suspended' && (
                <button className="btn small danger" onClick={() => ask('suspend', r.reported_id, who, r)}>Suspend</button>)}
              {r.reported_id && !r.reported_removed && (r.reported_on_hold
                ? <button className="btn small ghost" onClick={() => ask('lift', r.reported_id, who, r)}>Lift hold</button>
                : r.reported_status !== 'suspended' && <button className="btn small ghost" onClick={() => ask('hold', r.reported_id, who, r)}>Safety hold</button>)}
              {r.reported_id && !r.reported_removed && <button className="btn small danger ghost" onClick={() => ask('remove', r.reported_id, who, r)}>Remove permanently</button>}
              <button className="btn small ghost" onClick={() => ask('actioned', r.reported_id, who, r)}>Close as actioned</button>
              <button className="btn small ghost" onClick={() => ask('dismiss', r.reported_id, who, r)}>Dismiss</button>
            </div>
          </article>
        );
      })}
    </>
  );
}
