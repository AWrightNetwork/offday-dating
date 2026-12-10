'use client';
import { useEffect, useState } from 'react';
import Brand from '@/components/Brand';
import PinMark from '@/components/PinMark';
import { createClient } from '@/lib/supabase/client';
import { cleanCode, sendErrorMessage, signInErrorMessage } from '@/lib/signInMessages';

export default function Login() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const [arrival, setArrival] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [codeMsg, setCodeMsg] = useState('');

  useEffect(() => {
    setArrival(signInErrorMessage(new URLSearchParams(window.location.search).get('error')));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    setArrival(null);
    const site = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${site}/auth/callback` },
    });
    if (error) { setState('error'); setMsg(sendErrorMessage(error.message)); } else setState('sent');
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const token = cleanCode(code);
    if (!token) { setCodeMsg('Enter the code from the email. It’s 6 digits.'); return; }
    setChecking(true);
    setCodeMsg('');
    const { error } = await createClient().auth.verifyOtp({ email: email.trim(), token, type: 'email' });
    if (error) {
      setChecking(false);
      fetch('/api/security/signin-failed', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.trim(), reason: 'wrong_code' }) }).catch(() => {});
      setCodeMsg('That code didn’t work. Check it, or send a new email.');
      return;
    }
    window.location.assign('/crossroads');
  }

  return (
    <main className="auth">
      <section className="hero">
        <Brand white />
        <div className="hero-copy">
          <h1>Your next city could change everything.</h1>
          <p>Same city. Same off day. For people who travel for work.</p>
          <div className="pills"><span>Dating</span><span>Friends</span><span>On the road</span></div>
        </div>
        <div className="hero-mark" aria-hidden="true"><PinMark /></div>
      </section>
      <section className="auth-form">
        <div className="auth-box">
          <h2>Join Off Day or sign in</h2>
          <p className="sub">We&apos;ll email you a link. No password to remember. Membership is by invitation during the founding beta.</p>
          {state === 'sent' ? (
            <>
              <div className="note good" role="status">
                We sent a link to {email}. Open it on any device, or type the code from the email here. Both expire in one hour.
              </div>
              <form onSubmit={verify}>
                {codeMsg && <div className="note warn" role="alert">{codeMsg}</div>}
                <label className="field" htmlFor="code"><span>Code from the email</span>
                  <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10}
                    value={code} onChange={(e) => setCode(e.target.value)} />
                </label>
                <button className="btn" disabled={checking}>{checking ? 'Checking…' : 'Sign in with code'}</button>
              </form>
              <p className="meta"><button type="button" className="btn ghost small" onClick={() => { setState('idle'); setCode(''); setCodeMsg(''); }}>Use a different email or send again</button></p>
            </>
          ) : (
            <form onSubmit={submit}>
              {arrival && <div className="note warn" role="alert">{arrival}</div>}
              {state === 'error' && <div className="note warn" role="alert">{msg}</div>}
              <label className="field" htmlFor="email"><span>Email</span>
                <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button className="btn" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}</button>
            </form>
          )}
          <p className="foot"><a href="/safety">Safety</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>
        </div>
      </section>
    </main>
  );
}
