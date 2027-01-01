'use client';
import { planIdea, yesLabel } from '@/lib/yesTo';
import { useEffect, useState } from 'react';
import Sheet from './Sheet';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import { fmtDate, DAY_LABEL, type Shared } from '@/lib/format';
import { SLOTS, KINDS, type Slot, type Kind, type Plan } from '@/lib/plans';

/** Propose an off-day meetup on a date the two members share. */
/** With `counter`, the sheet answers that plan with another time (suggest_plan_time); it starts from the plan's own
 *  day, part of day, kind and place so only what changes needs touching. */
// `ideas` (development, 1 Jan): picks you both chose, offered once as an idea; fills day and activity only.
export default function PlanSheet({ open, onClose, matchId, name, shared, onSent, counter, ideas = [] }: {
  open: boolean; onClose: () => void; matchId: string; name: string; shared: Shared[]; onSent: () => void; counter?: Plan | null; ideas?: string[];
}) {
  const first = shared.find((s) => s.my_day === 'off' && s.their_day === 'off') ?? shared[0];
  const [date, setDate] = useState(first?.date ?? '');
  const [slot, setSlot] = useState<Slot>('afternoon');
  const [time, setTime] = useState('');
  const [kind, setKind] = useState<Kind>('coffee');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!open || !counter) return;
    setDate(counter.plan_date); setSlot(counter.slot); setTime(''); setKind(counter.kind); setPlace(counter.place); setNote('');
  }, [open, counter]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ideaGone, setIdeaGone] = useState(false);
  useEffect(() => { if (open) setIdeaGone(false); }, [open]);

  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const args = { on_date: date, at_slot: slot, at_time: time || null, what: kind, at_place: place.trim(), plan_note: note.trim() || null };
    const { error } = counter
      ? await createClient().rpc('suggest_plan_time', { target_plan: counter.id, ...args })
      : await createClient().rpc('propose_plan', { target_match: matchId, ...args });
    setBusy(false);
    if (error) {
      return setErr(error.message.includes('not allowed') ? 'That plan was already answered. Close this and check the chat.'
        : error.message.includes('no shared city') ? `You're no longer in the same city as ${name} that day.`
        : error.message.includes('too many') ? 'You already have 3 open plans in this chat. Wait for an answer first.'
        : (limitMessage(error) ?? 'Could not send the plan. Try again.'));
    }
    setPlace(''); setNote(''); setTime(''); onSent(); onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={counter ? 'Suggest another time' : 'Plan our off day'}>
      <h2 style={{ marginTop: 0 }}>{counter ? 'Suggest another time' : 'Plan our off day'}</h2>
      <p className="meta" style={{ marginTop: -6 }}>{counter ? `Change what doesn't work for you. ${name} can accept or suggest another time.` : `Suggest a time and a public place. ${name} can accept or suggest another time.`}</p>
      <form onSubmit={send}>
        {!counter && !ideaGone && ideas[0] && first && planIdea(ideas[0]) && (
          <div className="plan-idea">
            <span className="pv-k">AN IDEA FROM WHAT YOU BOTH SAID</span>
            <b>{yesLabel(ideas[0])} · {fmtDate(first.date)} in {first.city}</b>
            <div><button type="button" className="btn small" onClick={() => { const i = planIdea(ideas[0])!; setDate(first.date); setKind(i.kind); setNote(i.note); setIdeaGone(true); }}>Use this idea</button>
              <button type="button" className="linkbtn" onClick={() => setIdeaGone(true)}>Start blank</button></div>
          </div>
        )}
        <span className="field"><span>Which day</span></span>
        <div className="pickrow" role="group" aria-label="Which day">
          {shared.map((s) => (
            <button type="button" key={s.date} aria-pressed={date === s.date} onClick={() => setDate(s.date)} className="pick">
              <b>{fmtDate(s.date)}</b><small>{s.city}{s.my_day === 'off' && s.their_day === 'off' ? ' · both off' : ` · you: ${DAY_LABEL[s.my_day]?.toLowerCase()}`}</small>
            </button>
          ))}
        </div>
        <span className="field"><span>When</span></span>
        <div className="seg" role="group" aria-label="When">
          {SLOTS.map(([k, t]) => <button type="button" key={k} aria-pressed={slot === k} onClick={() => setSlot(k)}>{t}</button>)}
        </div>
        <label className="field" htmlFor="ptime"><span>Exact time (optional)</span>
          <input id="ptime" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <span className="field"><span>What</span></span>
        <div className="pickrow wrap" role="group" aria-label="What">
          {KINDS.map(([k, t]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)} className="pill-btn">{t}</button>)}
        </div>
        <label className="field" htmlFor="pplace"><span>Where</span>
          <input id="pplace" required minLength={2} maxLength={120} placeholder="Union Station café" value={place} onChange={(e) => setPlace(e.target.value)} />
          <small>Pick a busy public place for a first meetup.</small>
        </label>
        <label className="field" htmlFor="pnote"><span>Note (optional)</span>
          <input id="pnote" maxLength={300} placeholder="I'm free after 2" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {err && <div className="note warn" role="alert">{err}</div>}
        <button className="btn" disabled={busy || !date || place.trim().length < 2}>{busy ? 'Sending…' : counter ? `Send new time to ${name}` : `Send plan to ${name}`}</button>
      </form>
    </Sheet>
  );
}
