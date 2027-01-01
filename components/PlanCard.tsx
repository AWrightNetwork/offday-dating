'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { sendToFriend } from '@/lib/share';
import ActionButton from './ActionButton';
import { DONE_FOR_MS } from '@/lib/actionState';
import { respondError } from '@/lib/planErrors';
import { type Plan, when, what, shareText, uberLink, mapsLink, acceptLabel } from '@/lib/plans';
import { googleCalLink } from '@/lib/calendar';
import { checkinDue, localToday } from '@/lib/checkin';

// iPhone, iPad and Mac open a calendar file in Apple Calendar; everything else opens Google Calendar.
const isApple = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const calendarHref = (p: Plan, name: string) => (isApple() ? `/api/plans/${p.id}/calendar` : googleCalLink(p, name));

/** A plan inside the chat: accept / decline, then Share with a friend, add to calendar, a ride and directions. */
export default function PlanCard({ plan, me, name, answer, onChange, onSuggest }: { plan: Plan; me: string | null; name: string; answer?: boolean; onChange: () => void; onSuggest?: (p: Plan) => void }) {
  const [msg, setMsg] = useState('');
  const [met, setMet] = useState<boolean | undefined>(answer);
  useEffect(() => setMet(answer), [answer]);  // answers load just after the plans
  const due = plan.status === 'accepted' && checkinDue(plan.plan_date, plan.city?.timezone, new Date(), plan.slot, plan.start_time);
  const past = plan.plan_date < localToday(plan.city?.timezone);
  async function checkin(didMeet: boolean) {
    const { error } = await createClient().rpc('answer_meet_checkin', { target_plan: plan.id, did_meet: didMeet });
    if (error) { setMsg(respondError(error.message)); return false; }
    setTimeout(() => setMet(didMeet), DONE_FOR_MS);
    return true;
  }
  const mine = plan.proposer_id === me;
  async function respond(status: 'accepted' | 'declined' | 'cancelled') {
    setMsg('');
    const { error } = await createClient().rpc('respond_plan', { target_plan: plan.id, new_status: status });
    if (error) { setMsg(respondError(error.message)); return false; }   // the database's reason when people can act on it
    setTimeout(onChange, DONE_FOR_MS); // let the check show before the card updates
    return true;
  }
  async function share() {
    if (await sendToFriend(shareText(plan, name), { copyFirst: true }) === 'copied') setMsg('Copied. Paste it into a text to a friend.');
  }
  const label = plan.status === 'accepted' ? (mine ? `${name} accepted` : 'You accepted')
    : plan.status === 'declined' ? (mine ? `${name} can't make it` : 'You declined')
    : plan.status === 'cancelled' ? 'Cancelled'
    : plan.status === 'countered' ? (mine ? `${name} suggested another time` : 'You suggested another time')
    : mine ? `Waiting for ${name}` : plan.replaces ? `${name} suggested another time` : `${name} suggested a plan`;
  return (
    <div className={`plan ${plan.status}`}>
      <div className="plan-k">OFF-DAY PLAN · {plan.city?.name?.toUpperCase()}</div>
      <div className="plan-what">{what(plan)}</div>
      <div className="plan-when">{when(plan)}</div>
      {plan.note && <div className="plan-note">&ldquo;{plan.note}&rdquo;</div>}
      <div className={`plan-status ${plan.status}`}>{label}</div>
      {plan.status === 'proposed' && !mine && (
        <div className="plan-actions">
          <ActionButton className="btn small" onAction={() => respond('accepted')} done="Accepted">{acceptLabel(plan)}</ActionButton>
          {onSuggest && <button type="button" className="btn small ghost" onClick={() => onSuggest(plan)}>Suggest another time</button>}
          <ActionButton className="btn small ghost" onAction={() => respond('declined')} done="Sent">Can&apos;t make it</ActionButton>
        </div>
      )}
      {plan.status === 'accepted' && !past && (
        <div className="plan-actions">
          <button className="btn small" onClick={share}>Share with a friend</button>
          <a className="btn small ghost" href={calendarHref(plan, name)} target="_blank" rel="noopener noreferrer">Add to calendar</a>
          <a className="btn small ghost" href={uberLink(plan)} target="_blank" rel="noopener noreferrer">Get a ride</a>
          <a className="btn small ghost" href={mapsLink(plan)} target="_blank" rel="noopener noreferrer">Directions</a>
        </div>
      )}
      {due && met === undefined && (
        <div className="plan-checkin">
          <b>Did you meet {name}?</b>
          <small>Only you see your answer. It helps us see if Off Day works.</small>
          <div className="plan-actions">
            <ActionButton className="btn small" onAction={() => checkin(true)} done="Thanks">Yes, we met</ActionButton>
            <ActionButton className="btn small ghost" onAction={() => checkin(false)} done="Thanks">Not this time</ActionButton>
          </div>
        </div>
      )}
      {due && met !== undefined && (
        <div className="plan-checkin done">
          {met ? 'Glad you met.' : 'Thanks for telling us.'}{' '}
          <button className="linkish" onClick={() => setMet(undefined)}>Change</button>
        </div>
      )}
      {(plan.status === 'accepted' || (plan.status === 'proposed' && mine)) && !due && (
        <ActionButton className="plan-cancel" onAction={() => respond('cancelled')}>Cancel plan</ActionButton>
      )}
      {msg && <div className="meta" role="status">{msg}</div>}
    </div>
  );
}
