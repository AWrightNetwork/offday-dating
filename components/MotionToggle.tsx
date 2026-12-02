'use client';
import { useEffect, useState } from 'react';
import { MOTION_KEY, setAppReducedMotion } from '@/lib/motion';

/** Me → Notifications: reduce motion in Off Day only. The phone's own Reduce Motion setting always applies too. */
export default function MotionToggle() {
  const [on, setOn] = useState(false);
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    try { setOn(localStorage.getItem(MOTION_KEY) === 'reduced'); } catch { /* private mode */ }
    setPhone(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  }, []);
  return (
    <label className="toggle" htmlFor="reduce-motion">
      <div><b>Reduce motion</b><small>{phone ? 'Already on from your phone’s settings.' : 'Fades instead of sliding and zooming, on this device.'}</small></div>
      <input id="reduce-motion" type="checkbox" checked={on || phone} disabled={phone}
        onChange={(e) => { setOn(e.target.checked); setAppReducedMotion(e.target.checked); }} />
    </label>
  );
}
