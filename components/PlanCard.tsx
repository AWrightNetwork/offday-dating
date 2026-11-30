'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { type Plan, when, what, shareText, uberLink, mapsLink } from '@/lib/plans';

/** A plan inside the chat: accept / decline, then Share My Date, a ride and directions. */
export default function PlanCard({ plan, me, name, onChange }: { plan: Plan; me: string | null; name: string; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const mine = plan.proposer_id === me;
  async function respond(status: 'accepted' | 'declined' | 'cancelled') {
    setBusy(true); setMsg('');
    const { error } = await createClient().rpc('respond_plan', { target_plan: plan.id, new_status: status });
    setBusy(false);
    if (error) setMsg('That did not save. Try again.'); else onChange();
  }
  async function share() {
    const text = shareText(plan, name);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch { return; /* closed the share sheet */ }
    try { await navigator.clipboard.writeText(text); setMsg('Copied. Paste it into a text to a friend.'); }
    catch { window.location.href = `sms:?&body=${encodeURIComponent(text)}`; }
  }
  const label = plan.status === 'accepted' ? (mine ? `${name} accepted` : 'You accepted')
    : plan.status === 'declined' ? (mine ? `${name} can't make it` : 'You declined')
    : plan.status === 'cancelled' ? 'Cancelled'
    : mine ? `Waiting for ${name}` : `${name} suggested a plan`;
  return (
    <div className={`plan ${plan.status}`}>
      <div className="plan-k">OFF-DAY PLAN · {plan.city?.name?.toUpperCase()}</div>
      <div className="plan-what">{what(plan)}</div>
      <div className="plan-when">{when(plan)}</div>
      {plan.note && <div className="plan-note">&ldquo;{plan.note}&rdquo;</div>}
      <div className={`plan-status ${plan.status}`}>{label}</div>
      {plan.status === 'proposed' && !mine && (
        <div className="plan-actions">
          <button className="btn small" disabled={busy} onClick={() => respond('accepted')}>Accept</button>
          <button className="btn small ghost" disabled={busy} onClick={() => respond('declined')}>Can&apos;t make it</button>
        </div>
      )}
      {plan.status === 'accepted' && (
        <div className="plan-actions">
          <button className="btn small" onClick={share}>Share My Date</button>
          <a className="btn small ghost" href={uberLink(plan)} target="_blank" rel="noopener noreferrer">Get a ride</a>
          <a className="btn small ghost" href={mapsLink(plan)} target="_blank" rel="noopener noreferrer">Directions</a>
        </div>
      )}
      {(plan.status === 'accepted' || (plan.status === 'proposed' && mine)) && (
        <button className="plan-cancel" disabled={busy} onClick={() => respond('cancelled')}>Cancel plan</button>
      )}
      {msg && <div className="meta" role="status">{msg}</div>}
    </div>
  );
}
