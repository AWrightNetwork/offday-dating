'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Brand from '@/components/Brand';
import { createClient } from '@/lib/supabase/client';

export default function Pending() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  async function redeem(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg('');
    const { data, error } = await createClient().rpc('redeem_invite', { invite_code: code.trim() });
    setBusy(false);
    if (error) return setMsg('Something went wrong. Try again.');
    if (data === true) setAccepted(true); else setMsg('That code isn’t valid, has been used, or has expired.');
  }
  return (
    <main className="shell">
      <Brand right={<span className="pill">Founding beta</span>} />
      <h1>You&apos;re on the list</h1>
      <p className="sub">Off Day is invite-only while we build with our founding members. Enter your invite code, then finish your profile and add your dates. Every new member is approved by hand.</p>
      {msg && <div className="note warn" role="alert">{msg}</div>}
      {accepted ? (
        <div className="note" role="status">
          <b>Code accepted.</b> You&apos;re on the founding list. Every new member is approved by hand, usually within a day.
          While you wait, finish your profile and add your upcoming cities and dates: that&apos;s how Off Day finds people on your route.
          <p style={{ marginTop: 10 }}><button className="btn small" onClick={() => { router.push('/onboarding'); }}>Finish my profile</button></p>
        </div>
      ) : (
      <form onSubmit={redeem}>
        <label className="field" htmlFor="code"><span>Invite code</span>
          <input id="code" required minLength={6} maxLength={40} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Join'}</button>
      </form>
      )}
      <p className="meta" style={{ marginTop: 20 }}>Already approved? <a href="/crossroads">Go to Crossroads</a></p>
    </main>
  );
}
