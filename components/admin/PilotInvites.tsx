'use client';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { when } from './types';

type Settings = { allowance: number; paused: boolean; started_on: string; taken: number };
type Invite = { code: string; for_whom: string; created_at: string; expires_at: string | null; state: 'unused' | 'used' | 'revoked' | 'expired';
  used_by_name: string | null; used_at: string | null };

const STATE: Record<Invite['state'], string> = { unused: 'Not used yet', used: 'Used', revoked: 'Revoked', expired: 'Expired' };

/**
 * Pilot invitations: one single-use code per named person, inside a shared allowance. Codes can be revoked and
 * invitations paused. Using a code never approves anyone: new members still wait for approval.
 */
export default function PilotInvites({ onMessage }: { onMessage: (m: string) => void }) {
  const [s, setS] = useState<Settings | null>(null);
  const [list, setList] = useState<Invite[]>([]);
  const [who, setWho] = useState('');
  const [fresh, setFresh] = useState<{ code: string; who: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const sb = createClient();
    sb.rpc('admin_pilot_settings').then(({ data }) => setS((data as Settings) ?? null));
    sb.rpc('admin_pilot_invites').then(({ data }) => setList((data ?? []) as Invite[]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { data, error } = await createClient().rpc('admin_create_pilot_invite', { for_whom: who.trim() });
    setBusy(false);
    if (error) {
      onMessage(error.message.includes('invites_paused') ? 'Invitations are paused. Resume them to make a code.'
        : error.message.includes('allowance_reached') ? 'The pilot allowance is used up.' : 'Could not make a code. Try again.');
      return;
    }
    setFresh({ code: data as string, who: who.trim() }); setWho(''); load();
  };
  const revoke = async (code: string) => {
    if (!window.confirm(`Revoke ${code}? It will stop working at once.`)) return;
    const { error } = await createClient().rpc('admin_revoke_invite', { invite_code: code, note: null });
    onMessage(error ? 'Could not revoke. Try again.' : `${code} revoked. Logged in the decision log.`); load();
  };
  const pause = async (paused: boolean) => {
    const { error } = await createClient().rpc('admin_set_invites_paused', { paused });
    onMessage(error ? 'Could not change that. Try again.' : paused ? 'Invitations paused. Unused codes won’t work until you resume.' : 'Invitations resumed.');
    load();
  };
  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => onMessage('Copied.'), () => undefined);

  if (!s) return null;
  const left = Math.max(0, s.allowance - s.taken);
  return (
    <>
      <h2>Pilot invitations</h2>
      <div className={`invite-bar${s.paused ? ' paused' : ''}`}>
        <div><b>{s.taken} of {s.allowance}</b><small>places used ({left} left)</small></div>
        <div><b>{s.paused ? 'Paused' : 'Open'}</b><small>{s.paused ? 'Codes don’t work right now' : 'Codes work'}</small></div>
        <button className={`btn small ${s.paused ? '' : 'ghost'}`} onClick={() => pause(!s.paused)}>{s.paused ? 'Resume' : 'Pause'}</button>
      </div>
      <p className="meta">One code per person, single use, expires in 14 days. Using a code doesn&apos;t approve anyone: you still approve each new member below.</p>
      <form onSubmit={create} className="row">
        <label className="field" htmlFor="invite-who"><span>Who is this code for?</span>
          <input id="invite-who" required minLength={2} maxLength={80} placeholder="Name, and how you know them" value={who} onChange={(e) => setWho(e.target.value)} /></label>
        <button className="btn small" style={{ marginBottom: 14 }} disabled={busy || s.paused || left === 0}>Make code</button>
      </form>
      {fresh && (
        <div className="note invite-fresh" role="status">
          <div>Code for {fresh.who}: <b className="mono">{fresh.code}</b></div>
          <button className="btn small ghost" onClick={() => copy(fresh.code)}>Copy code</button>
        </div>
      )}
      {list.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="admin">
            <thead><tr><th>Code</th><th>For</th><th>State</th><th></th></tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.code}>
                  <td><span className="mono">{i.code}</span><br /><small className="meta">{when(i.created_at)}</small></td>
                  <td><small>{i.for_whom}</small></td>
                  <td><small>{STATE[i.state]}{i.state === 'used' && i.used_by_name ? ` by ${i.used_by_name}` : ''}</small></td>
                  <td>{i.state === 'unused' && <button className="btn small ghost" onClick={() => revoke(i.code)}>Revoke</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
