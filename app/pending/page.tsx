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
  async function redeem(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg('');
    const { data, error } = await createClient().rpc('redeem_invite', { invite_code: code.trim() });
    setBusy(false);
    if (error) return setMsg('Something went wrong. Try again.');
    if (data === true) { router.replace('/me'); router.refresh(); } else setMsg('That code is not valid or has been used.');
  }
  return (
    <main className="shell">
      <Brand right={<span className="pill">Founding beta</span>} />
      <h1>You&apos;re on the list</h1>
      <p className="sub">Off Day is invite-only while we build with our founding members. Enter your invite code, or wait for the team to approve you.</p>
      {msg && <div className="note warn" role="alert">{msg}</div>}
      <form onSubmit={redeem}>
        <label className="field" htmlFor="code"><span>Invite code</span>
          <input id="code" required minLength={6} maxLength={40} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Join'}</button>
      </form>
      <p className="meta" style={{ marginTop: 20 }}>Already approved? <a href="/crossroads">Go to Crossroads</a></p>
    </main>
  );
}
