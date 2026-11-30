'use client';
import { useEffect, useState } from 'react';
import PinMark from './PinMark';

// Launch animation: the heart pin fills with cobalt, spins, then opens into the app.
// Shown once per browser session (and on every home-screen launch, which starts a new session).
export default function Splash() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem('od-splash')) { setDone(true); return; }
      sessionStorage.setItem('od-splash', '1');
    } catch { /* storage blocked: still play once */ }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setDone(true), reduce ? 500 : 2300);
    return () => clearTimeout(t);
  }, []);
  if (done) return null;
  return (
    <div className="splash" role="status" aria-label="Loading Off Day">
      <div className="splash-pin"><PinMark animated /></div>
    </div>
  );
}
