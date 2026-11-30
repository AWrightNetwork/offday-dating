'use client';
import { useState } from 'react';
import Brand from '@/components/Brand';
import { createClient } from '@/lib/supabase/client';

export default function Login() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    const site = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${site}/auth/callback` },
    });
    if (error) { setState('error'); setMsg(error.message); } else setState('sent');
  }
  return (
    <main className="shell">
      <Brand />
      <h1>Sign in</h1>
      <p className="sub">We&apos;ll email you a sign-in link. No password to remember.</p>
      {state === 'sent' ? (
        <div className="note good" role="status">Check your email for a link to {email}. It expires in one hour.</div>
      ) : (
        <form onSubmit={submit}>
          {state === 'error' && <div className="note warn" role="alert">{msg || 'Could not send the link. Try again.'}</div>}
          <label className="field" htmlFor="email"><span>Email</span>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}</button>
        </form>
      )}
    </main>
  );
}
