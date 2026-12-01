'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Sheet from '@/components/Sheet';

type Member = { id: string; first_name: string; age: number; role_title: string | null; tour_name: string | null; company: string | null;
  status: string; verification: string; created_at: string; open_reports: number };
type Report = { id: string; created_at: string; level: 1 | 2 | 3; due_at: string; first_look_at: string | null; status: string;
  reason: string; details: string | null; admin_note: string | null; reporter_name: string | null; reported_id: string | null;
  reported_name: string | null; reported_status: string | null; reported_on_hold: boolean; reported_removed: boolean;
  other_reports: number; had_match: boolean };
type Entry = { at: string; actor_name: string; action: string; member_name: string | null; note: string | null };
type Decision = { kind: 'dismiss' | 'actioned' | 'suspend' | 'hold' | 'lift' | 'remove'; report?: Report; memberId: string | null; name: string };

const LEVEL = { 1: 'Level 1 · Serious harm', 2: 'Level 2 · Harm online', 3: 'Level 3 · Integrity' } as const;
const ACTION: Record<string, string> = {
  safety_hold: 'Safety hold on', lift_hold: 'Safety hold lifted', no_auto_hold: 'Alert only (no match)', suspend: 'Suspended',
  reinstate: 'Reinstated', approve: 'Approved', remove: 'Removed permanently', report_reviewing: 'Review started',
  report_actioned: 'Report actioned', report_dismissed: 'Report dismissed', report_open: 'Report reopened', create_invite: 'Invite created',
  verification_verified: 'Marked verified', verification_unverified: 'Verification removed',
};
const DECIDE: Record<Decision['kind'], { title: string; button: string; danger?: boolean; hint: string }> = {
  dismiss: { title: 'Dismiss this report', button: 'Dismiss report', hint: 'Not credible after review. If this report caused a safety hold, the hold lifts.' },
  actioned: { title: 'Close as actioned', button: 'Close report', hint: 'Use after you have suspended, removed or warned the member.' },
  suspend: { title: 'Suspend temporarily', button: 'Suspend', danger: true, hint: 'They can’t use Discover, Crossroads or chats and are told their account is under review. You can reinstate them.' },
  hold: { title: 'Put on safety hold', button: 'Put on hold', danger: true, hint: 'Hidden from everyone and chats paused, without a suspension.' },
  lift: { title: 'Lift the safety hold', button: 'Lift hold', hint: 'They become visible again and their chats reopen.' },
  remove: { title: 'Remove permanently', button: 'Remove permanently', danger: true, hint: 'Final. Their chats end and they are told the decision is final. This cannot be undone here.' },
};

function dueLabel(r: Report) {
  if (r.first_look_at) return { text: 'First look done', late: false };
  const ms = new Date(r.due_at).getTime() - Date.now();
  const h = Math.round(Math.abs(ms) / 36e5);
  if (ms < 0) return { text: `First look overdue by ${h || '<1'}h`, late: true };
  return { text: `First look due in ${h || '<1'}h`, late: h < 3 };
}
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function Admin() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [log, setLog] = useState<Entry[]>([]);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [cityMsg, setCityMsg] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const sb = createClient();
    sb.rpc('admin_member_queue').then(({ data }) => setMembers((data ?? []) as Member[]));
    sb.rpc('admin_report_queue').then(({ data }) => setReports((data ?? []) as Report[]));
    sb.rpc('admin_audit_log', { max_rows: 50 }).then(({ data }) => setLog((data ?? []) as Entry[]));
  }, []);
  useEffect(() => {
    load();
    // Opening Admin clears the urgent-report alerts
    createClient().auth.getUser().then(({ data }) => data.user && createClient().from('notifications').update({ read_at: new Date().toISOString() })
      .eq('user_id', data.user.id).eq('kind', 'urgent_report').is('read_at', null));
  }, [load]);

  const setMember = async (id: string, status?: string, verification?: string, why?: string) => {
    const { error } = await createClient().rpc('admin_set_member', { target: id, new_status: status ?? null, new_verification: verification ?? null, note: why ?? null });
    setMsg(error ? error.message : 'Updated.'); load();
  };
  const startReview = async (r: Report) => {
    const { error } = await createClient().rpc('admin_resolve_report', { report: r.id, new_status: 'reviewing', note: null });
    setMsg(error ? error.message : 'Review started. First look recorded.'); load();
  };
  async function decide(e: React.FormEvent) {
    e.preventDefault(); if (!decision) return;
    setBusy(true);
    const sb = createClient(); const why = note.trim(); const d = decision;
    let error: { message: string } | null = null;
    if (d.kind === 'dismiss' || d.kind === 'actioned') ({ error } = await sb.rpc('admin_resolve_report', { report: d.report!.id, new_status: d.kind === 'dismiss' ? 'dismissed' : 'actioned', note: why }));
    if (d.kind === 'suspend') ({ error } = await sb.rpc('admin_set_member', { target: d.memberId, new_status: 'suspended', new_verification: null, note: why }));
    if (d.kind === 'hold' || d.kind === 'lift') ({ error } = await sb.rpc('admin_hold', { target: d.memberId, put_on: d.kind === 'hold', note: why }));
    if (d.kind === 'remove') ({ error } = await sb.rpc('admin_remove_member', { target: d.memberId, note: why }));
    setBusy(false);
    if (error) { setMsg(error.message === 'add a short reason' ? 'Add a short reason (it goes in the log).' : error.message); return; }
    setMsg(`${DECIDE[d.kind].button}: done and logged.`); setDecision(null); setNote(''); load();
  }
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await createClient().rpc('admin_create_invite', { invite_code: code.trim(), uses: 1 });
    setMsg(error ? 'Could not create that code (it may already exist).' : `Invite ${code.trim()} created.`); setCode(''); load();
  };
  const importCities = async () => {
    setCityMsg('Loading world cities… this takes about a minute. Keep this page open.');
    try {
      const r = await fetch('/api/admin/import-cities', { method: 'POST' });
      const j = await r.json();
      setCityMsg(r.ok ? `Done: ${j.inserted} cities added, ${j.linked} linked to their metro area${j.total_cities ? `, ${j.total_cities} cities in total` : ''}.` : `Stopped: ${j.error}`);
    } catch { setCityMsg('The request failed. Try again; it is safe to run more than once.'); }
  };

  if (members === null) return <p className="meta">Loading…</p>;
  if (members.length === 0) return <div className="empty"><b>Admins only</b></div>;
  const ask = (kind: Decision['kind'], memberId: string | null, name: string, report?: Report) => { setNote(''); setDecision({ kind, memberId, name, report }); };
  const urgent = reports.filter((r) => r.level === 1).length;

  return (
    <>
      <h1>Admin</h1>
      {msg && <div className="note" role="status">{msg}</div>}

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

      <h2>Decision log</h2>
      <p className="meta" style={{ marginTop: -6 }}>Every action is recorded here with who did it and why. Entries can&apos;t be edited or deleted.</p>
      {log.length === 0 ? <p className="meta">No entries yet.</p> : (
        <ul className="audit">
          {log.map((e, i) => (
            <li key={i}><small>{when(e.at)} · {e.actor_name}</small>
              <div><b>{ACTION[e.action] ?? e.action}</b>{e.member_name && <> · {e.member_name}</>}</div>
              {e.note && <small className="meta">{e.note}</small>}
            </li>
          ))}
        </ul>
      )}

      <h2>Founding invites</h2>
      <form onSubmit={invite} className="row">
        <label className="field" htmlFor="code"><span>New single-use code</span><input id="code" minLength={6} maxLength={40} required value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <button className="btn small" style={{ marginBottom: 14 }}>Create</button>
      </form>

      <h2>World cities</h2>
      <p className="meta">One-time setup: adds about 24,000 cities worldwide (every city over 15,000 people) and links suburbs to their metro area. Safe to run again.</p>
      <button className="btn small" onClick={importCities}>Load world cities</button>
      {cityMsg && <p className="meta" role="status">{cityMsg}</p>}
      <p className="meta" style={{ marginTop: 12 }}>Only mark someone verified after checking their work (for example a laminate, credits, a call sheet, a work badge or a reference you trust). See docs/MODERATION.md and the Serious Report Playbook.</p>

      <Sheet open={!!decision} onClose={() => setDecision(null)} title={decision ? DECIDE[decision.kind].title : ''}>
        {decision && (
          <form onSubmit={decide}>
            <p className="meta" style={{ marginTop: -4 }}><b>{decision.name}.</b> {DECIDE[decision.kind].hint}</p>
            <label className="field" htmlFor="why"><span>Reason (goes in the decision log)</span>
              <textarea id="why" required minLength={5} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="One or two sentences: what you saw and why you decided this" /></label>
            <button className={`btn${DECIDE[decision.kind].danger ? ' danger' : ''}`} disabled={busy || note.trim().length < 5}>{DECIDE[decision.kind].button}</button>
          </form>
        )}
      </Sheet>
    </>
  );
}
