'use client';
// Me → Edit profile → Say yes to (development, 1 Jan 2027). Its own section with its own Save; optional.
import { useEffect, useState } from 'react';
import YesPicker from './YesPicker';
import ActionButton from './ActionButton';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';

export default function YesEditor({ uid }: { uid: string }) {
  const [saved, setSaved] = useState<string[] | null>(null);
  const [v, setV] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => {
    createClient().from('profiles').select('yes_to').eq('id', uid).single()
      .then(({ data, error }) => { if (!error) { const y = ((data as { yes_to?: string[] } | null)?.yes_to ?? []); setSaved(y); setV(y); } });
  }, [uid]);
  if (saved === null) return null;
  const changed = [...v].sort().join() !== [...saved].sort().join();
  async function save() {
    const { error } = await createClient().from('profiles').update({ yes_to: v }).eq('id', uid);
    setMsg(error ? { ok: false, t: limitMessage(error) ?? 'Could not save.' } : { ok: true, t: 'Saved.' });
    if (!error) setSaved(v);
  }
  return (
    <section className="yes-editor" aria-labelledby="yes-h">
      <h2 id="yes-h">Say yes to</h2>
      <p className="meta">Optional. Up to five things you’d happily do on an off day. Shared picks show up for people you cross paths with.</p>
      <YesPicker value={v} onChange={(x) => { setV(x); setMsg(null); }} />
      <ActionButton onAction={save} disabled={!changed}>Save picks</ActionButton>
      {msg && <div className={msg.ok ? 'note good' : 'note warn'} role="alert">{msg.t}</div>}
    </section>
  );
}
