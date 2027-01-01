'use client';
// Like with a note (PRIVATE PROTOTYPE, 1 Jan 2027), website: the same reply as the app's NoteSheet. Their answer at the
// top, a note of up to 140 characters, an optional shared-day chip, Send like with note. The database applies the rules.
import { useState } from 'react';
import Sheet from './Sheet';
import ActionButton from './ActionButton';
import { createClient } from '@/lib/supabase/client';
import { NOTE_MAX, looksLikeContact, noteReady, shortDay } from '@/lib/notes';
import { limitMessage } from '@/lib/errors';

type Shared = { date: string; city: string };
export default function NoteSheet({ open, onClose, targetId, name, bio, shared, onSent }: {
  open: boolean; onClose: () => void; targetId: string; name: string; bio: string; shared: Shared[]; onSent: (matchId: string | null) => void;
}) {
  const [text, setText] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const next = shared[0];
  const left = NOTE_MAX - text.trim().length;
  const contact = looksLikeContact(text);
  async function send() {
    const { data, error } = await createClient().rpc('like_with_note', { target: targetId, note: text.trim(), on_day: day });
    if (error) { setErr(limitMessage(error) ?? 'That did not send. Try again.'); return; }
    setText(''); setDay(null); setErr(''); onSent((data as string | null) ?? null);
  }
  return (
    <Sheet open={open} onClose={onClose} title={`Reply to ${name}`}>
      <div className="note-sheet">
        <div className="note-quote"><span className="pv-k">{name.toUpperCase()}’S PERFECT OFF DAY</span><p>“{bio}”</p></div>
        {next && <button type="button" role="checkbox" aria-checked={!!day} className={day ? 'note-chip on' : 'note-chip'} onClick={() => setDay((d) => (d ? null : next.date))}>
          {day ? '✓ ' : '+ '}{shortDay(next.date)} in {next.city}</button>}
        {/* The box, its count and Send sit together, so all three stay in view above a phone keyboard. */}
        <label className="field note-field" htmlFor="note-input"><span className="sr-only">Your note to {name}</span>
          <textarea id="note-input" maxLength={140} rows={3} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="What caught your eye? Say something only you would say." aria-describedby="note-count" />
          <small id="note-count" className={left < 20 ? 'note-count warn' : 'note-count'} aria-live="polite">{left} left</small></label>
        {contact && <small className="warn" aria-live="polite">Keep numbers and other apps for the chat, once you match.</small>}
        {err && <div className="note warn" role="alert">{err}</div>}
        <ActionButton onAction={send} disabled={!noteReady(text) || contact}>Send like with note</ActionButton>
        <p className="meta small" style={{ textAlign: 'center', margin: 0 }}>{name} sees it with your profile. If they like you back, it starts your chat.</p>
      </div>
    </Sheet>
  );
}
