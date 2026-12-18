'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { when } from './types';

type Row = { email: string; note: string; added_at: string; revoked_at: string | null; has_account: boolean };

/**
 * Who may use Off Day while it is private (the access list the database checks on every request). Adding someone
 * lets them sign in and set up a profile; they still need approval below. Removing someone cuts them off at once,
 * including any open session. Both need a short reason and go in the decision log. Nothing is ever deleted.
 */
export default function AccessList({ onMessage }: { onMessage: (m: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [email, setEmail] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);

  const load = useCallback(() => {
    createClient().rpc('admin_access_list').then(({ data, error }) => setRows(error ? [] : ((data ?? []) as Row[])));
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const who = email.trim().toLowerCase();
    const { error } = await createClient().rpc('admin_grant_access', { member_email: who, note: why.trim() });
    setBusy(false);
    if (error) { onMessage(error.message === 'add a short reason' ? 'Add a short reason (it goes in the decision log).' : `Could not add that email (${error.message}).`); return; }
    onMessage(`${who} can now sign in. Approve their profile once they send it.`); setEmail(''); setWhy(''); load();
  };
  const remove = async (r: Row) => {
    const note = window.prompt(`Remove access for ${r.email}? They are signed out of everything at once.\n\nReason (goes in the decision log):`);
    if (note === null) return;
    const { data, error } = await createClient().rpc('admin_revoke_access', { member_email: r.email, note: note.trim() });
    onMessage(error ? (error.message === 'add a short reason' ? 'Add a short reason (at least 5 characters).' : `Could not remove access (${error.message}).`)
      : data ? `${r.email} no longer has access. Logged.` : `${r.email} had no access to remove.`);
    load();
  };

  if (rows === null) return null;
  const active = rows.filter((r) => !r.revoked_at), removed = rows.filter((r) => r.revoked_at);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && why.trim().length >= 5;
  return (
    <>
      <h2>Access list ({active.length})</h2>
      <p className="meta">Off Day is private: only these emails can sign in and use it. Adding someone doesn&apos;t approve them; you still review their profile below.</p>
      <form onSubmit={add} className="row" aria-label="Give access">
        <label className="field" htmlFor="access-email"><span>Email</span>
          <input id="access-email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></label>
        <label className="field" htmlFor="access-why"><span>Reason (goes in the decision log)</span>
          <input id="access-why" required minLength={5} maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Who they are and how you know them" /></label>
        <button className="btn small" style={{ marginBottom: 14 }} disabled={busy || !valid}>Give access</button>
      </form>
      <div style={{ overflowX: 'auto' }}>
        <table className="admin" data-table="access">
          <thead><tr><th>Email</th><th>Reason</th><th>Account</th><th></th></tr></thead>
          <tbody>
            {active.map((r) => (
              <tr key={r.email} data-email={r.email}>
                <td><span className="mono">{r.email}</span><br /><small className="meta">Added {when(r.added_at)}</small></td>
                <td><small>{r.note}</small></td>
                <td><small>{r.has_account ? 'Signed up' : 'Not yet'}</small></td>
                <td><button className="btn small ghost" onClick={() => remove(r)}>Remove access</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {removed.length > 0 && (
        <p className="meta"><button type="button" className="btn ghost small" onClick={() => setShowRemoved((x) => !x)}>
          {showRemoved ? 'Hide' : 'Show'} removed ({removed.length})</button></p>
      )}
      {showRemoved && (
        <ul className="meta" aria-label="Removed access">
          {removed.map((r) => <li key={r.email} data-removed={r.email}><span className="mono">{r.email}</span>, removed {when(r.revoked_at!)}. Give access again with the form above.</li>)}
        </ul>
      )}
    </>
  );
}
