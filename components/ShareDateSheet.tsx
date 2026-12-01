'use client';
import { useState } from 'react';
import Sheet from './Sheet';
import { freeShareText } from '@/lib/starters';
import { sendToFriend } from '@/lib/share';

/** Share My Date when there's no accepted plan: asks when and where (and who, if we don't already know). */
export default function ShareDateSheet({ open, onClose, name, whenPlaceholder = 'Thursday, 7pm', defaultWhen = '' }: {
  open: boolean; onClose: () => void; name?: string; whenPlaceholder?: string; defaultWhen?: string;
}) {
  const [who, setWho] = useState(''); const [when, setWhen] = useState(''); const [where, setWhere] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Share My Date">
      <form onSubmit={(e) => { e.preventDefault(); onClose(); sendToFriend(freeShareText(name ?? (who.trim() || 'someone'), when || defaultWhen, where)); }}>
        {name ? (
          <p className="meta" style={{ marginTop: -4 }}>Send a friend where you&apos;ll be. Nothing is shared with {name} or Off Day.</p>
        ) : (
          <label className="field" htmlFor="sd-who"><span>Who you&apos;re meeting (first name)</span><input id="sd-who" maxLength={40} value={who} onChange={(e) => setWho(e.target.value)} /></label>
        )}
        <label className="field" htmlFor="sd-when"><span>When</span><input id="sd-when" maxLength={60} placeholder={whenPlaceholder} value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <label className="field" htmlFor="sd-where"><span>Where</span><input id="sd-where" maxLength={80} placeholder="Name of the place" value={where} onChange={(e) => setWhere(e.target.value)} /></label>
        <button className="btn">Choose who to send it to</button>
      </form>
    </Sheet>
  );
}
