'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/** Founding invites, unblocking a mistakenly blocked email, and the one-time world-cities import. */
export default function SetupTools({ onMessage }: { onMessage: (m: string) => void }) {
  const [code, setCode] = useState('');
  const [cityMsg, setCityMsg] = useState('');
  const [email, setEmail] = useState('');
  const [why, setWhy] = useState('');
  const [bans, setBans] = useState<{ total: number; older_than_a_year: number; keys_in_use: { version: number; key_present: boolean }[] } | null>(null);
  useEffect(() => { createClient().rpc('admin_banned_summary').then(({ data }) => setBans(data ?? null)); }, []);
  const unblock = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await createClient().rpc('admin_unblock_email', { email: email.trim(), note: why.trim() });
    onMessage(error ? (error.message.includes('short reason') ? 'Add a short reason (5+ characters).' : 'Could not unblock. Try again.')
      : data ? 'Unblocked. They can sign up again. Logged in the decision log.' : 'That email is not blocked.');
    if (!error) { setEmail(''); setWhy(''); }
  };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await createClient().rpc('admin_create_invite', { invite_code: code.trim(), uses: 1 });
    onMessage(error ? 'Could not create that code (it may already exist).' : `Invite ${code.trim()} created.`); setCode('');
  };
  const importCities = async () => {
    setCityMsg('Loading world cities… this takes about a minute. Keep this page open.');
    try {
      const r = await fetch('/api/admin/import-cities', { method: 'POST' });
      const j = await r.json();
      setCityMsg(r.ok ? `Done: ${j.inserted} cities added, ${j.linked} linked to their metro area${j.total_cities ? `, ${j.total_cities} cities in total` : ''}.` : `Stopped: ${j.error}`);
    } catch { setCityMsg('The request failed. Try again; it is safe to run more than once.'); }
  };
  return (
    <>
      <h2>Founding invites</h2>
      <form onSubmit={invite} className="row">
        <label className="field" htmlFor="code"><span>New single-use code</span><input id="code" minLength={6} maxLength={40} required value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <button className="btn small" style={{ marginBottom: 14 }}>Create</button>
      </form>

      <h2>Unblock an email</h2>
      {bans && <p className="meta">{bans.total} blocked {bans.total === 1 ? 'email' : 'emails'}{bans.older_than_a_year > 0 && <>, {bans.older_than_a_year} older than a year (review them)</>}.
        {bans.keys_in_use.some((k) => !k.key_present) && <b style={{ color: 'var(--warn)' }}> A blocking key is missing: blocks made with it no longer work. Restore it from your backup.</b>}</p>}
      <p className="meta">When you remove someone for safety or abuse you can block their email from rejoining. Use this after an appeal or if a block was a mistake. The email is not stored.</p>
      <form onSubmit={unblock}>
        <label className="field" htmlFor="unblock-email"><span>Email</span><input id="unblock-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field" htmlFor="unblock-why"><span>Reason (goes in the decision log)</span><input id="unblock-why" minLength={5} required value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <button className="btn small" style={{ marginBottom: 14 }}>Unblock</button>
      </form>

      <h2>World cities</h2>
      <p className="meta">One-time setup: adds about 24,000 cities worldwide (every city over 15,000 people) and links suburbs to their metro area. Safe to run again.</p>
      <button className="btn small" onClick={importCities}>Load world cities</button>
      {cityMsg && <p className="meta" role="status">{cityMsg}</p>}
      <p className="meta" style={{ marginTop: 12 }}>Only mark someone verified after checking their work (for example a laminate, credits, a call sheet, a work badge or a reference you trust). See docs/MODERATION.md and the Serious Report Playbook.</p>
    </>
  );
}
