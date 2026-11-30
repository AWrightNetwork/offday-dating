'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Member = { id: string; first_name: string; age: number; role_title: string | null; tour_name: string | null; company: string | null;
  status: string; verification: string; created_at: string; open_reports: number };
type Report = { id: string; reported_id: string | null; reason: string; details: string | null; status: string; created_at: string };

export default function Admin() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [cityMsg, setCityMsg] = useState('');
  const load = () => {
    const sb = createClient();
    sb.rpc('admin_member_queue').then(({ data }) => setMembers((data ?? []) as Member[]));
    sb.from('reports').select('id, reported_id, reason, details, status, created_at').in('status', ['open', 'reviewing']).order('created_at').then(({ data }) => setReports((data ?? []) as Report[]));
  };
  useEffect(load, []);
  const setMember = async (id: string, status?: string, verification?: string) => {
    const { error } = await createClient().rpc('admin_set_member', { target: id, new_status: status ?? null, new_verification: verification ?? null });
    setMsg(error ? error.message : 'Updated.'); load();
  };
  const resolve = async (id: string, status: string) => { await createClient().rpc('admin_resolve_report', { report: id, new_status: status }); load(); };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await createClient().rpc('admin_create_invite', { invite_code: code.trim(), uses: 1 });
    setMsg(error ? 'Could not create that code (it may already exist).' : `Invite ${code.trim()} created.`); setCode('');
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
  const name = (id: string | null) => members.find((m) => m.id === id)?.first_name ?? 'Deleted member';
  return (
    <>
      <h1>Admin</h1>
      {msg && <div className="note" role="status">{msg}</div>}
      <h2>Founding invites</h2>
      <form onSubmit={invite} className="row">
        <label className="field" htmlFor="code"><span>New single-use code</span><input id="code" minLength={6} maxLength={40} required value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <button className="btn small" style={{ marginBottom: 14 }}>Create</button>
      </form>
      <h2>Open reports ({reports.length})</h2>
      {reports.length === 0 ? <p className="meta">None.</p> : reports.map((r) => (
        <div className="stopcard" key={r.id}>
          <div className="when">{new Date(r.created_at).toLocaleString()} · about {name(r.reported_id)}</div>
          <div style={{ fontWeight: 800 }}>{r.reason}</div>
          {r.details && <p className="meta">{r.details}</p>}
          <div className="row">
            {r.reported_id && <button className="btn small danger" onClick={() => setMember(r.reported_id!, 'suspended')}>Suspend member</button>}
            <button className="btn small" onClick={() => resolve(r.id, 'actioned')}>Mark actioned</button>
            <button className="btn small ghost" onClick={() => resolve(r.id, 'dismissed')}>Dismiss</button>
          </div>
        </div>
      ))}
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
                  {m.status !== 'approved' && <button className="btn small" onClick={() => setMember(m.id, 'approved')}>Approve</button>}
                  {m.verification !== 'verified' && <button className="btn small ghost" onClick={() => setMember(m.id, undefined, 'verified')}>Mark verified</button>}
                  {m.status !== 'suspended' && <button className="btn small danger" onClick={() => setMember(m.id, 'suspended')}>Suspend</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>World cities</h2>
      <p className="meta">One-time setup: adds about 24,000 cities worldwide (every city over 15,000 people) and links suburbs to their metro area. Safe to run again.</p>
      <button className="btn small" onClick={importCities}>Load world cities</button>
      {cityMsg && <p className="meta" role="status">{cityMsg}</p>}
      <p className="meta" style={{ marginTop: 12 }}>Only mark someone verified after checking their entertainment or travel work (for example a laminate, credits, a call sheet, or a reference you trust). See docs/MODERATION.md.</p>
    </>
  );
}
