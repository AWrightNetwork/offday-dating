'use client';
import Link from 'next/link';
import { play, buzz } from '@/lib/feedback';
import Skeleton from '@/components/Skeleton';
import { Fragment, use, useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import { PAUSED_ACTION, isPausedError } from '@/lib/pause';
import { recheckPause, usePauseState } from '@/components/usePauseState';
import { hurtful, scamSignal, SCAM_COPY } from '@/lib/safetyText';
import Avatar from '@/components/Avatar';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { IconBack, IconSend } from '@/components/icons';
import { chatStamps } from '@/lib/chatTime';
import { fmtDate, localDateOf, type Shared, type Card } from '@/lib/format';
import PlanCard from '@/components/PlanCard';
import PlanSheet from '@/components/PlanSheet';
import ActionMenu from '@/components/ActionMenu';
import ShareDateSheet from '@/components/ShareDateSheet';
import { sendToFriend } from '@/lib/share';
import { chatLead } from '@/lib/overlap';
import { starters } from '@/lib/starters';
import { type Plan, shareText, nextSharePlan } from '@/lib/plans';

type Msg = { id: number; sender_id: string; body: string; created_at: string };
// A message you sent that the server hasn't confirmed yet (or that failed). Shown at once, like iMessage.
type Out = { key: string; body: string; state: 'sending' | 'failed'; at: string };
const TYPING_SEND_EVERY = 2000;  // tell the other person at most every 2 s while you type
const TYPING_SHOW_FOR = 3500;    // show their typing dots for 3.5 s after the last signal
type Other = { other_id: string; first_name: string; photo_path: string | null; next_shared: string | null };
const PAGE = 50;

export default function Chat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [me, setMe] = useState<string | null>(null);
  const [other, setOther] = useState<Other | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [more, setMore] = useState(false);
  const { paused } = usePauseState();   // emergency pause: sending and new plans stop; Share My Date and the menu don't
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [shared, setShared] = useState<Shared[]>([]);
  const [bio, setBio] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [counter, setCounter] = useState<Plan | null>(null);  // the plan being answered with another time
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [outbox, setOutbox] = useState<Out[]>([]);
  const [sentId, setSentId] = useState<number | null>(null);      // your newest confirmed message shows "Sent"
  const [fresh, setFresh] = useState<Set<number>>(new Set());      // replies that just arrived fade in
  const [typing, setTyping] = useState(false);
  const typingOff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTypingSent = useRef(0);
  const meRef = useRef<string | null>(null);
  const chan = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null);
  const [ended, setEnded] = useState<{ first_name: string; other_id: string; ended_at: string } | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});  // your own "Did you meet?" answers
  const loadPlans = useCallback(async () => {
    const sb = createClient();
    const { data } = await sb.from('plans').select('*, city:cities(name, region, country, timezone)').eq('match_id', id).order('created_at');
    const list = (data ?? []) as unknown as Plan[];
    setPlans(list);
    const accepted = list.filter((p) => p.status === 'accepted').map((p) => p.id);
    if (!accepted.length) return;
    const { data: mine } = await sb.from('meet_checkins').select('plan_id, met').in('plan_id', accepted);
    setAnswers(Object.fromEntries((mine ?? []).map((a) => [a.plan_id as string, a.met as boolean])));
  }, [id]);
  const bottom = useRef<HTMLDivElement>(null);
  const urls = usePhotoUrls([other?.photo_path]);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(({ data }) => { meRef.current = data.user?.id ?? null; setMe(meRef.current); });
    sb.rpc('my_matches').then(async ({ data }) => {
      const live = ((data ?? []) as (Other & { match_id: string })[]).find((m) => m.match_id === id) ?? null;
      if (!live) {
        // Ended by the other person in the last 30 days: read-only, with Report.
        const { data: e } = await sb.rpc('ended_matches');
        setEnded(((e ?? []) as { match_id: string; first_name: string; other_id: string; ended_at: string }[]).find((m) => m.match_id === id) ?? null);
      }
      setOther(live);
    });
    // newest page first (fixes audit D2: history no longer stops at 300)
    sb.from('messages').select('id, sender_id, body, created_at').eq('match_id', id).order('id', { ascending: false }).limit(PAGE)
      .then(({ data }) => { const rows = (data ?? []) as Msg[]; setMsgs(rows.reverse()); setMore(rows.length === PAGE); });
    sb.rpc('mark_match_read', { target_match: id });
    loadPlans();
    const ch = sb.channel('chat-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plans', filter: `match_id=eq.${id}` }, () => loadPlans())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${id}` }, (p) => {
        const m = p.new as Msg;
        setMsgs((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
        if (m.sender_id !== meRef.current) { setFresh((f) => new Set(f).add(m.id)); play('msg'); } // your own echo stays put
        setTyping(false);
        sb.rpc('mark_match_read', { target_match: id });
      })
      // Typing signal: an empty broadcast, never stored. Your own signals don't echo back to you.
      .on('broadcast', { event: 'typing' }, () => {
        setTyping(true); clearTimeout(typingOff.current);
        typingOff.current = setTimeout(() => setTyping(false), TYPING_SHOW_FOR);
      })
      .subscribe();
    chan.current = ch;
    return () => { chan.current = null; clearTimeout(typingOff.current); sb.removeChannel(ch); };
  }, [id, loadPlans]);

  // Dates the two of you share (for planning), from the same card Discover uses.
  useEffect(() => {
    if (!other) return;
    createClient().rpc('get_profile_card', { target: other.other_id }).then(({ data }) => {
      const card = ((data ?? []) as Card[])[0]; setShared(card?.shared ?? []); setBio(card?.bio ?? null);
    });
  }, [other]);

  // Open at the newest message, and follow new ones. `other` is in the list because the chat isn't on screen until it loads.
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [other, msgs.length, plans.length, outbox.length, typing]);

  function signalTyping() {
    const now = Date.now();
    if (now - lastTypingSent.current < TYPING_SEND_EVERY) return;
    lastTypingSent.current = now;
    chan.current?.send({ type: 'broadcast', event: 'typing', payload: {} });
  }

  const loadEarlier = useCallback(async () => {
    if (!msgs.length) return;
    const { data } = await createClient().from('messages').select('id, sender_id, body, created_at').eq('match_id', id)
      .lt('id', msgs[0].id).order('id', { ascending: false }).limit(PAGE);
    const rows = ((data ?? []) as Msg[]).reverse();
    setMsgs((list) => [...rows, ...list]); setMore(rows.length === PAGE);
  }, [id, msgs]);

  async function send(e?: React.FormEvent, confirmed = false) {
    e?.preventDefault();
    const body = draft.trim(); if (!body) return;
    if (!confirmed && hurtful(body)) { setNudge(true); return; }
    setNudge(false); setDraft(''); setErr('');
    deliver({ key: `o${Date.now()}`, body, state: 'sending', at: new Date().toISOString() });
  }

  // Show the message at once, then confirm it. On failure it stays, marked "Not sent", with Retry.
  async function deliver(o: Out) {
    setOutbox((list) => [...list.filter((x) => x.key !== o.key), { ...o, state: 'sending' }]);
    const { data, error } = await createClient().from('messages').insert({ match_id: id, body: o.body }).select('id, sender_id, body, created_at').single();
    if (error) {
      setOutbox((list) => list.map((x) => (x.key === o.key ? { ...x, state: 'failed' } : x)));
      play('err'); buzz('err');
      setErr(limitMessage(error) ?? '');
      if (isPausedError(error)) recheckPause();
      return;
    }
    setErr('');
    setOutbox((list) => list.filter((x) => x.key !== o.key));
    setMsgs((list) => (list.some((x) => x.id === data.id) ? list : [...list, data as Msg]));
    setSentId((data as Msg).id);
    play('sent');
  }

  const nextPlan = nextSharePlan(plans);
  // Share My Date works in every chat: with an accepted plan it shares that; otherwise it asks when and where.
  function shareDate() {
    if (!other) return;
    if (nextPlan) sendToFriend(shareText(nextPlan, other.first_name)); else setShareOpen(true);
  }

  if (other === undefined) return <Skeleton kind="chat" />;
  if (other === null && ended) return (
    <>
      <div className="top">
        <Link className="back" href="/matches" aria-label="Back to messages"><IconBack /></Link>
        <span className="item" style={{ boxShadow: 'none', padding: 0 }}>
          <Avatar name={ended.first_name} size={40} />
          <span><b>{ended.first_name}</b><small>Chat ended {fmtDate(localDateOf(ended.ended_at))}</small></span>
        </span>
      </div>
      <div className="msgs" style={{ paddingBottom: 170 }}>
        {more && <button className="btn small ghost" style={{ alignSelf: 'center' }} onClick={loadEarlier}>Load earlier messages</button>}
        {msgs.map((m) => <div key={'m' + m.id} className={`b${m.sender_id === me ? ' me' : ''}`}>{m.body}</div>)}
        <div className="b sys">{ended.first_name} ended this chat. It stays here for 30 days in case you need to report something.</div>
        <div ref={bottom} style={{ scrollMarginBottom: 190 }} />
      </div>
      <div className="composer-wrap ended-bar">
        <button className="btn" onClick={() => setMenuOpen(true)}>Report {ended.first_name}</button>
        <p className="meta">Reporting also blocks them. If you&apos;re in danger, call your local emergency number (911 in the US).</p>
      </div>
      <ActionMenu open={menuOpen} onClose={() => setMenuOpen(false)} name={ended.first_name} otherId={ended.other_id} startWith="report" />
    </>
  );
  if (other === null) return <div className="empty"><b>This chat is closed</b><Link href="/matches">Back to matches</Link></div>;
  return (
    <>
      <div className="top">
        <Link className="back" href="/matches" aria-label="Back to matches"><IconBack /></Link>
        <Link className="item" style={{ boxShadow: 'none', padding: 0 }} href={`/people/${other.other_id}`}>
          <Avatar name={other.first_name} url={other.photo_path ? urls[other.photo_path] : undefined} size={40} />
          <span><b>{other.first_name}</b><small>{chatLead(shared) ?? (other.next_shared ? `Same city · ${fmtDate(other.next_shared)}` : 'Matched')}</small></span>
        </Link>
        <button className="more" aria-label={`Options for ${other.first_name}`} onClick={() => setMenuOpen(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
        </button>
      </div>
      <div className="msgs" style={{ paddingBottom: 150 }}>
        {more && <button className="btn small ghost" style={{ alignSelf: 'center' }} onClick={loadEarlier}>Load earlier messages</button>}
        {shared[0] && <Link href={`/day/${shared[0].date}`} className="b sys day-link">Open your day in {shared[0].city}, {fmtDate(shared[0].date)} →</Link>}
        <div className="b sys">You matched. Keep first meetups in public places, and tell a friend or someone you work with where you&apos;re going.</div>
        {[...msgs.map((m, i) => {
          const scam = m.sender_id !== me ? scamSignal(m.body, i) : null;
          return { at: m.created_at, from: m.sender_id as string | null, el: (
            <div key={'m' + m.id} className="bwrap">
              <div className={`b${m.sender_id === me ? ' me' : ''}${fresh.has(m.id) ? ' arrive' : ''}`}>{m.body}</div>
              {m.id === sentId && outbox.length === 0 && <div className="b-status">Sent</div>}
              {scam && (
                <div className="scam-note" role="note">
                  <b>Be careful.</b> {SCAM_COPY[scam]} <button type="button" onClick={() => setReportOpen(true)}>Report {other.first_name}</button>
                </div>
              )}
            </div>
          ) };
        }),
          ...plans.map((pl) => ({ at: pl.created_at, from: null as string | null, el: <PlanCard key={'p' + pl.id} plan={pl} me={me} name={other.first_name} answer={answers[pl.id]} onChange={loadPlans} onSuggest={(p) => { setCounter(p); setPlanOpen(true); }} /> }))]
          .sort((a, b) => a.at.localeCompare(b.at))
          .map((x, i, all) => {   // a divider when the day changes; a small time at the end of each run (lib/chatTime)
            if (i === 0) stamps = chatStamps(all);
            const st = stamps[i];
            return <Fragment key={'t' + i}>{st.day && <div className="chat-day" role="separator">{st.day}</div>}{x.el}
              {st.time && <div className={`b-time${x.from === me ? ' me' : ''}`}>{st.time}</div>}</Fragment>;
          })}
        {outbox.map((o) => (
          <div key={o.key} className="bwrap">
            <div className={`b me${o.state === 'failed' ? ' failed' : ' pending'}`}>{o.body}</div>
            {o.state === 'sending' ? <div className="b-status" role="status">Sending…</div> : (
              <div className="b-status failed" role="alert">
                Not sent. <button type="button" onClick={() => deliver(o)}>Retry</button>
                <button type="button" onClick={() => setOutbox((l) => l.filter((x) => x.key !== o.key))}>Delete</button>
              </div>
            )}
          </div>
        ))}
        {typing && <div className="b typing" role="status" aria-label={`${other.first_name} is typing`}><span /><span /><span /></div>}
        {msgs.length === 0 && plans.length === 0 && (
          <div className="starters" aria-label="Conversation starters">
            <small>Not sure what to say? Tap one to edit it.</small>
            {starters(shared[0], bio).map((t) => <button type="button" key={t} onClick={() => { setDraft(t); document.getElementById('msg')?.focus(); }}>{t}</button>)}
          </div>
        )}
        {err && <div className="note warn" role="alert">{err}</div>}
        <div ref={bottom} style={{ scrollMarginBottom: 190 }} />
      </div>
      <div className="composer-wrap">
        <div className="chatbar">
          {shared.length > 0 && <button type="button" disabled={paused} onClick={() => { setCounter(null); setPlanOpen(true); }}>Plan our off day</button>}
          <button type="button" onClick={shareDate}>Share My Date</button>
        </div>
      {nudge && (
        <div className="nudge" role="alert">
          <b>Are you sure?</b> This might come across as hurtful. Messages like this get reported.
          <span><button type="button" onClick={() => setNudge(false)}>Edit</button><button type="button" onClick={() => send(undefined, true)}>Send anyway</button></span>
        </div>
      )}
      {paused && <p className="paused-note" role="status">{PAUSED_ACTION}</p>}
      <form className="composer" onSubmit={send}>
        <label className="sr" htmlFor="msg">Message {other.first_name}</label>
        <input id="msg" autoComplete="off" maxLength={2000} placeholder={`Message ${other.first_name}`} value={draft} disabled={paused} onChange={(e) => { setDraft(e.target.value); setNudge(false); if (e.target.value) signalTyping(); }} />
        <button aria-label="Send" disabled={paused}><IconSend /></button>
      </form>
      </div>
      <ActionMenu open={menuOpen} onClose={() => setMenuOpen(false)} name={other.first_name} otherId={other.other_id} matchId={id}
        onShareDate={shareDate} />
      <ActionMenu open={reportOpen} onClose={() => setReportOpen(false)} name={other.first_name} otherId={other.other_id} matchId={id} startWith="report" />
      <ShareDateSheet open={shareOpen} onClose={() => setShareOpen(false)} name={other.first_name} />
      <PlanSheet open={planOpen} onClose={() => { setPlanOpen(false); setCounter(null); }} matchId={id} name={other.first_name} shared={shared} onSent={loadPlans} counter={counter} />
    </>
  );
}
  let stamps: ReturnType<typeof chatStamps> = [];   // filled from the sorted conversation below
