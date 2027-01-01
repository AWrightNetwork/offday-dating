'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';

export type Discretion = { tour_name: string; company: string; hide_from_own_tour: boolean; hide_from_company: boolean; reveal_city_on_day: boolean; snoozed: boolean };

export default function DiscretionForm({ uid, initial, onSaved, submitLabel = 'Save privacy settings' }: { uid: string; initial: Discretion; onSaved?: () => void; submitLabel?: string }) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState('');
  const set = <K extends keyof Discretion>(k: K, val: Discretion[K]) => setV((p) => ({ ...p, [k]: val }));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await createClient().from('profiles').update({ ...v, tour_name: v.tour_name.trim() || null, company: v.company.trim() || null }).eq('id', uid);
    setMsg(error ? (limitMessage(error) ?? 'Could not save.') : 'Saved.');
    if (!error) onSaved?.();
  }
  const Toggle = ({ k, title, sub }: { k: 'hide_from_own_tour' | 'hide_from_company' | 'reveal_city_on_day' | 'snoozed'; title: string; sub: string }) => (
    <label className="toggle" htmlFor={k}><div><b>{title}</b><small>{sub}</small></div>
      <input id={k} type="checkbox" checked={v[k]} onChange={(e) => set(k, e.target.checked)} /></label>
  );
  return (
    <form onSubmit={save}>
      <p className="meta">Your tour, production or team and your company are never shown to anyone. They&apos;re only used to keep you hidden.</p>
      <div className="row">
        <label className="field" htmlFor="tour"><span>Tour, production or team</span><input id="tour" maxLength={80} value={v.tour_name} onChange={(e) => set('tour_name', e.target.value)} /></label>
        <label className="field" htmlFor="co"><span>Company</span><input id="co" maxLength={80} value={v.company} onChange={(e) => set('company', e.target.value)} /></label>
      </div>
      <Toggle k="hide_from_own_tour" title="Hide me from my own tour, production or team" sub="People who enter the same name never see you" />
      <Toggle k="hide_from_company" title="Hide me from my company" sub="People who enter the same company never see you" />
      <Toggle k="reveal_city_on_day" title="Reveal my city on the day" sub="You appear in a city only from the day before you're there" />
      <Toggle k="snoozed" title="Take a break" sub="Snooze: you’re hidden and Discover and Crossroads pause. Your matches and chats stay. Turn it off any time." />
      <button className="btn" style={{ marginTop: 12 }}>{submitLabel}</button>
      {msg && <p className="meta" role="status">{msg}</p>}
    </form>
  );
}
