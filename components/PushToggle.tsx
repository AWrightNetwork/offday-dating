'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
function keyBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
type State = 'loading' | 'unsupported' | 'install-first' | 'off' | 'on' | 'blocked';

/** Turn push notifications on or off for this device. */
export default function PushToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setState(ios && !standalone ? 'install-first' : 'unsupported'); return;
    }
    if (Notification.permission === 'denied') { setState('blocked'); return; }
    navigator.serviceWorker.register('/sw.js').then(async (reg) => {
      const sub = await reg.pushManager.getSubscription();
      setState(sub && Notification.permission === 'granted' ? 'on' : 'off');
    }).catch(() => setState('unsupported'));
  }, []);

  async function turnOn() {
    setBusy(true); setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'blocked' : 'off'); return; }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
      const j = sub.toJSON();
      const { error } = await createClient().rpc('register_push', { sub_endpoint: j.endpoint, sub_p256dh: j.keys?.p256dh, sub_auth: j.keys?.auth, sub_ua: navigator.userAgent.slice(0, 300) });
      if (error) throw error;
      setState('on'); setMsg('Notifications are on for this device.');
    } catch { setMsg('Could not turn on notifications. Try again.'); }
    finally { setBusy(false); }
  }
  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await createClient().from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
      setState('off'); setMsg('Notifications are off for this device.');
    } finally { setBusy(false); }
  }

  if (state === 'loading') return null;
  if (compact && (state === 'on' || state === 'unsupported')) return null;
  return (
    <div className={compact ? 'note' : ''} style={compact ? { display: 'flex', alignItems: 'center', gap: 12 } : undefined}>
      {state === 'install-first' && <p className={compact ? '' : 'meta'} style={{ margin: 0 }}>To get notifications on iPhone, add Off Day to your Home Screen first: tap <b>Share</b>, then <b>Add to Home Screen</b>, then open Off Day from that icon.</p>}
      {state === 'blocked' && <p className={compact ? '' : 'meta'} style={{ margin: 0 }}>Notifications are blocked for Off Day. Turn them on in your phone or browser settings.</p>}
      {state === 'unsupported' && <p className="meta" style={{ margin: 0 }}>This browser can&apos;t show notifications.</p>}
      {state === 'off' && (
        <>
          <span style={{ flex: 1 }}>{compact ? 'Get notified about matches, messages and plans.' : <span className="meta">Matches, messages and off-day plans. Message text never shows on your lock screen.</span>}</span>
          <button className="btn small" disabled={busy} onClick={turnOn}>Turn on notifications</button>
        </>
      )}
      {state === 'on' && !compact && (
        <><span className="meta" style={{ flex: 1 }}>On for this device.</span> <button className="btn small ghost" disabled={busy} onClick={turnOff}>Turn off</button></>
      )}
      {msg && <p className="meta" role="status" style={{ margin: '6px 0 0' }}>{msg}</p>}
    </div>
  );
}
