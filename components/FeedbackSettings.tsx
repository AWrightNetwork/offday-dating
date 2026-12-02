'use client';
import { useEffect, useState } from 'react';
import { soundOn, hapticsOn, setSound, setHaptics, play, buzz, deviceSupport } from '@/lib/feedback';

/** Me → Notifications: Sounds (off by default) and Vibration for key moments. Saved on this device. */
export default function FeedbackSettings() {
  const [sound, setS] = useState(false);
  const [hap, setH] = useState(true);
  const [dev, setDev] = useState<'vibrate' | 'ios' | 'none'>('none');
  useEffect(() => { setS(soundOn()); setH(hapticsOn()); setDev(deviceSupport()); }, []);
  return (
    <>
      <label className="toggle" htmlFor="fb-sound">
        <div><b>Sounds</b><small>Soft sounds for likes, messages and saves, and a chime when you match. Follows your phone&apos;s silent switch.</small></div>
        <input id="fb-sound" type="checkbox" checked={sound} onChange={(e) => { setS(e.target.checked); setSound(e.target.checked); if (e.target.checked) play('match', true); }} />
      </label>
      {sound && <div className="fb-try"><span>Hear them:</span>
        <button type="button" className="btn small ghost" onClick={() => play('like', true)}>Like</button>
        <button type="button" className="btn small ghost" onClick={() => play('msg', true)}>Message</button>
        <button type="button" className="btn small ghost" onClick={() => play('match', true)}>Match</button></div>}
      {dev !== 'none' && (
        <label className="toggle" htmlFor="fb-hap">
          <div><b>Vibration</b><small>{dev === 'ios' ? 'A light tap when you match or something goes wrong. iPhone browsers only allow a light tap.' : 'A short buzz when you match, when something goes wrong, and for urgent alerts.'}</small></div>
          <input id="fb-hap" type="checkbox" checked={hap} onChange={(e) => { setH(e.target.checked); setHaptics(e.target.checked); if (e.target.checked) buzz('match', true); }} />
        </label>
      )}
    </>
  );
}
