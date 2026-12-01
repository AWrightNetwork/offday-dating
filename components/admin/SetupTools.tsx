'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/** Founding invites and the one-time world-cities import. */
export default function SetupTools({ onMessage }: { onMessage: (m: string) => void }) {
  const [code, setCode] = useState('');
  const [cityMsg, setCityMsg] = useState('');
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

      <h2>World cities</h2>
      <p className="meta">One-time setup: adds about 24,000 cities worldwide (every city over 15,000 people) and links suburbs to their metro area. Safe to run again.</p>
      <button className="btn small" onClick={importCities}>Load world cities</button>
      {cityMsg && <p className="meta" role="status">{cityMsg}</p>}
      <p className="meta" style={{ marginTop: 12 }}>Only mark someone verified after checking their work (for example a laminate, credits, a call sheet, a work badge or a reference you trust). See docs/MODERATION.md and the Serious Report Playbook.</p>
    </>
  );
}
