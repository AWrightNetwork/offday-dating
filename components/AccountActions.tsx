'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { signOutHere } from '@/lib/signOutHere';

export default function AccountActions() {
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function signOut() { await signOutHere(); window.location.href = '/'; }
  async function del() {
    setBusy(true); setErr('');
    const res = await fetch('/api/account/delete', { method: 'POST' });
    if (!res.ok) { setBusy(false); return setErr('Could not delete your account. Contact support.'); }
    await createClient().auth.signOut(); window.location.href = '/?deleted=1';
  }
  return (
    <div className="stack">
      <button className="btn ghost" onClick={signOut}>Sign out</button>
      <h2>Delete account</h2>
      <p className="meta">This permanently deletes your profile, photos, travel dates, likes, matches and messages. It can&apos;t be undone.</p>
      {err && <div className="note warn" role="alert">{err}</div>}
      <label className="field" htmlFor="del"><span>Type DELETE to confirm</span><input id="del" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></label>
      <button className="btn danger" disabled={busy || confirm !== 'DELETE'} onClick={del}>{busy ? 'Deleting…' : 'Delete my account'}</button>
    </div>
  );
}
