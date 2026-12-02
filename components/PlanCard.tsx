'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { sendToFriend } from '@/lib/share';
import ActionButton from './ActionButton';
import { DONE_FOR_MS } from '@/lib/actionState';
import { type Plan, when, what, shareText, uberLink, mapsLink } from '@/lib/plans';

/** A plan inside the chat: accept / decline, then Share My Date, a ride and directions. */
export default function PlanCard({ plan, me, name, onChange }: { plan: Plan; me: string | null; name: string; onChange: () => void }) {
  const [msg, setMsg] = useState('');
  const mine = plan.proposer_id === me;
  async function respond(status: 'accepted' | 'declined' | 'cancelled') {
    setMsg('');
    const { error } = await createClient().rpc('respond_plan', { target_plan: plan.id, new_status: status });
    if (error) { setMsg('That did not save. Try again.'); return false; }
    setTimeout(onChange, DONE_FOR_MS); // let the check show before the card updates
    return true;
  }
  async function share() {
    if (await sendToFriend(shareText(plan, name), { copyFirst: true }) === 'copied') setMsg('Copied. Paste it into a text to a friend.');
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
          <ActionButton className="btn small" onAction={() => respond('accepted')} done="Accepted">Accept</ActionButton>
          <ActionButton className="btn small ghost" onAction={() => respond('declined')} done="Sent">Can&apos;t make it</ActionButton>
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
        <ActionButton className="plan-cancel" onAction={() => respond('cancelled')}>Cancel plan</ActionButton>
      )}
      {msg && <div className="meta" role="status">{msg}</div>}
    </div>
  );
}
