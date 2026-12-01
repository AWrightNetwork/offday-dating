'use client';
import Link from 'next/link';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { limitMessage } from '@/lib/errors';
import { hurtful, scamSignal, SCAM_COPY } from '@/lib/safetyText';
import Avatar from '@/components/Avatar';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { IconBack, IconSend } from '@/components/icons';
import { fmtDate, type Shared, type Card } from '@/lib/format';
import PlanCard from '@/components/PlanCard';
import PlanSheet from '@/components/PlanSheet';
import ActionMenu from '@/components/ActionMenu';
import Sheet from '@/components/Sheet';
import { cardOverlap } from '@/lib/overlap';
import { starters, freeShareText } from '@/lib/starters';
import { type Plan, shareText } from '@/lib/plans';

type Msg = { id: number; sender_id: string; body: string; created_at: string };
type Other = { other_id: string; first_name: string; photo_path: string | null; next_shared: string | null };
const PAGE = 50;

export default function Chat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [me, setMe] = useState<string | null>(null);
  const [other, setOther] = useState<Other | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [shared, setShared] = useState<Shared[]>([]);
  const [bio, setBio] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareWhen, setShareWhen] = useState(''); const [shareWhere, setShareWhere] = useState('');
  const [planOpen, setPlanOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [ended, setEnded] = useState<{ first_name: string; other_id: string; ended_at: string } | null>(null);
  const loadPlans = useCallback(() => {
    createClient().from('plans').select('*, city:cities(name, region, country)').eq('match_id', id).order('created_at')
      .then(({ data }) => setPlans((data ?? []) as unknown as Plan[]));
  }, [id]);
  const bottom = useRef<HTMLDivElement>(null);
  const urls = usePhotoUrls([other?.photo_path]);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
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
        sb.rpc('mark_match_read', { target_match: id });
      })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [id, loadPlans]);

  // Dates the two of you share (for planning), from the same card Discover uses.
  useEffect(() => {
    if (!other) return;
    createClient().rpc('get_profile_card', { target: other.other_id }).then(({ data }) => {
      const card = ((data ?? []) as Card[])[0]; setShared(card?.shared ?? []); setBio(card?.bio ?? null);
    });
  }, [other]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, plans.length]);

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
    const { data, error } = await createClient().from('messages').insert({ match_id: id, body }).select('id, sender_id, body, created_at').single();
    if (error) { setDraft(body); return setErr(limitMessage(error) ?? 'Message not sent. This chat is closed or paused right now.'); }
    setMsgs((list) => (list.some((x) => x.id === data.id) ? list : [...list, data as Msg]));
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextPlan = plans.filter((pl) => pl.status === 'accepted' && pl.plan_date >= today).sort((a, b) => a.plan_date.localeCompare(b.plan_date))[0];
  async function shareOut(text: string) {
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch { return; }
    window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
  }
  // Share My Date works in every chat: with an accepted plan it shares that; otherwise it asks when and where.
  function shareDate() {
    if (!other) return;
    if (nextPlan) shareOut(shareText(nextPlan, other.first_name)); else setShareOpen(true);
  }

  if (other === undefined) return <p className="meta">Loading…</p>;
  if (other === null && ended) return (
    <>
      <div className="top">
        <Link className="back" href="/matches" aria-label="Back to messages"><IconBack /></Link>
        <span className="item" style={{ boxShadow: 'none', padding: 0 }}>
          <Avatar name={ended.first_name} size={40} />
          <span><b>{ended.first_name}</b><small>Chat ended {fmtDate(ended.ended_at.slice(0, 10))}</small></span>
        </span>
      </div>
      <div className="msgs" style={{ paddingBottom: 170 }}>
        {more && <button className="btn small ghost" style={{ alignSelf: 'center' }} onClick={loadEarlier}>Load earlier messages</button>}
        {msgs.map((m) => <div key={'m' + m.id} className={`b${m.sender_id === me ? ' me' : ''}`}>{m.body}</div>)}
        <div className="b sys">{ended.first_name} ended this chat. It stays here for 30 days in case you need to report something.</div>
        <div ref={bottom} />
      </div>
      <div className="composer-wrap ended-bar">
        <button className="btn" onClick={() => setMenuOpen(true)}>Report {ended.first_name}</button>
        <p className="meta">Reporting also blocks them. If you&apos;re in danger, call 911.</p>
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
          <span><b>{other.first_name}</b><small>{cardOverlap(shared)?.lead ?? (other.next_shared ? `Same city · ${fmtDate(other.next_shared)}` : 'Matched')}</small></span>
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
          return { at: m.created_at, el: (
            <div key={'m' + m.id} className="bwrap">
              <div className={`b${m.sender_id === me ? ' me' : ''}`}>{m.body}</div>
              {scam && (
                <div className="scam-note" role="note">
                  <b>Be careful.</b> {SCAM_COPY[scam]} <button type="button" onClick={() => setReportOpen(true)}>Report {other.first_name}</button>
                </div>
              )}
            </div>
          ) };
        }),
          ...plans.map((pl) => ({ at: pl.created_at, el: <PlanCard key={'p' + pl.id} plan={pl} me={me} name={other.first_name} onChange={loadPlans} /> }))]
          .sort((a, b) => a.at.localeCompare(b.at)).map((x) => x.el)}
        {msgs.length === 0 && plans.length === 0 && (
          <div className="starters" aria-label="Conversation starters">
            <small>Not sure what to say? Tap one to edit it.</small>
            {starters(shared[0], bio).map((t) => <button type="button" key={t} onClick={() => { setDraft(t); document.getElementById('msg')?.focus(); }}>{t}</button>)}
          </div>
        )}
        {err && <div className="note warn" role="alert">{err}</div>}
        <div ref={bottom} />
      </div>
      <div className="composer-wrap">
        <div className="chatbar">
          {shared.length > 0 && <button type="button" onClick={() => setPlanOpen(true)}>Plan our off day</button>}
          <button type="button" onClick={shareDate}>Share My Date</button>
        </div>
      {nudge && (
        <div className="nudge" role="alert">
          <b>Are you sure?</b> This might come across as hurtful. Messages like this get reported.
          <span><button type="button" onClick={() => setNudge(false)}>Edit</button><button type="button" onClick={() => send(undefined, true)}>Send anyway</button></span>
        </div>
      )}
      <form className="composer" onSubmit={send}>
        <label className="sr" htmlFor="msg">Message {other.first_name}</label>
        <input id="msg" autoComplete="off" maxLength={2000} placeholder={`Message ${other.first_name}`} value={draft} onChange={(e) => { setDraft(e.target.value); setNudge(false); }} />
        <button aria-label="Send"><IconSend /></button>
      </form>
      </div>
      <ActionMenu open={menuOpen} onClose={() => setMenuOpen(false)} name={other.first_name} otherId={other.other_id} matchId={id}
        onShareDate={shareDate} />
      <ActionMenu open={reportOpen} onClose={() => setReportOpen(false)} name={other.first_name} otherId={other.other_id} matchId={id} startWith="report" />
      <Sheet open={shareOpen} onClose={() => setShareOpen(false)} title="Share My Date">
        <form onSubmit={(e) => { e.preventDefault(); setShareOpen(false); shareOut(freeShareText(other.first_name, shareWhen, shareWhere)); }}>
          <p className="meta" style={{ marginTop: -4 }}>Send a friend where you&apos;ll be. Nothing is shared with {other.first_name} or Off Day.</p>
          <label className="field" htmlFor="sw"><span>When</span><input id="sw" maxLength={60} placeholder="Thursday, 7pm" value={shareWhen} onChange={(e) => setShareWhen(e.target.value)} /></label>
          <label className="field" htmlFor="sp"><span>Where</span><input id="sp" maxLength={80} placeholder="Name of the place" value={shareWhere} onChange={(e) => setShareWhere(e.target.value)} /></label>
          <button className="btn">Choose who to send it to</button>
        </form>
      </Sheet>
      <PlanSheet open={planOpen} onClose={() => setPlanOpen(false)} matchId={id} name={other.first_name} shared={shared} onSent={loadPlans} />
    </>
  );
}
