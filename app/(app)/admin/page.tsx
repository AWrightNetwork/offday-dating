'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import ReportQueue from '@/components/admin/ReportQueue';
import MemberTable from '@/components/admin/MemberTable';
import DecisionLog from '@/components/admin/DecisionLog';
import DecisionSheet from '@/components/admin/DecisionSheet';
import SetupTools from '@/components/admin/SetupTools';
import PilotDashboard from '@/components/admin/PilotDashboard';
import PilotInvites from '@/components/admin/PilotInvites';
import PilotMembers from '@/components/admin/PilotMembers';
import AccessList from '@/components/admin/AccessList';
import PauseSwitch from '@/components/admin/PauseSwitch';
import type { Ask, Decision, Entry, Member, Report } from '@/components/admin/types';

/** Admin: loads the data and holds the shared state; each section is its own component. */
export default function Admin() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [log, setLog] = useState<Entry[]>([]);
  const [msg, setMsg] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [tick, setTick] = useState(0); // reloads the pilot sections after any change

  const load = useCallback(() => {
    setTick((t) => t + 1);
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
  const ask: Ask = (kind, memberId, name, report) => setDecision({ kind, memberId, name, report });

  if (members === null) return <p className="meta">Loading…</p>;
  if (members.length === 0) return <div className="empty"><b>Admins only</b></div>;
  return (
    <>
      <h1>Admin</h1>
      {msg && <div className="note" role="status">{msg}</div>}
      <PauseSwitch key={`p${tick}`} onMessage={(m) => { setMsg(m); load(); }} />
      <ReportQueue reports={reports} ask={ask} startReview={startReview} />
      <PilotDashboard key={`d${tick}`} />
      <PilotInvites onMessage={(m) => { setMsg(m); load(); }} />
      <PilotMembers key={`m${tick}`} onChanged={(m) => { setMsg(m); load(); }} />
      <AccessList key={`a${tick}`} onMessage={(m) => { setMsg(m); load(); }} />
      <MemberTable members={members} ask={ask} setMember={setMember} />
      <DecisionLog log={log} />
      <SetupTools onMessage={(m) => { setMsg(m); load(); }} />
      <DecisionSheet decision={decision} onClose={() => setDecision(null)} onDone={(m) => { setMsg(m); load(); }} />
    </>
  );
}
