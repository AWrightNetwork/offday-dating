'use client';
import Link from 'next/link';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { IconBack, IconSend } from '@/components/icons';
import { fmtDate } from '@/lib/format';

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
  const bottom = useRef<HTMLDivElement>(null);
  const urls = usePhotoUrls([other?.photo_path]);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
    sb.rpc('my_matches').then(({ data }) => setOther(((data ?? []) as (Other & { match_id: string })[]).find((m) => m.match_id === id) ?? null));
    // newest page first (fixes audit D2: history no longer stops at 300)
    sb.from('messages').select('id, sender_id, body, created_at').eq('match_id', id).order('id', { ascending: false }).limit(PAGE)
      .then(({ data }) => { const rows = (data ?? []) as Msg[]; setMsgs(rows.reverse()); setMore(rows.length === PAGE); });
    sb.rpc('mark_match_read', { target_match: id });
    const ch = sb.channel('chat-' + id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${id}` }, (p) => {
        const m = p.new as Msg;
        setMsgs((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
        sb.rpc('mark_match_read', { target_match: id });
      })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [id]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  const loadEarlier = useCallback(async () => {
    if (!msgs.length) return;
    const { data } = await createClient().from('messages').select('id, sender_id, body, created_at').eq('match_id', id)
      .lt('id', msgs[0].id).order('id', { ascending: false }).limit(PAGE);
    const rows = ((data ?? []) as Msg[]).reverse();
    setMsgs((list) => [...rows, ...list]); setMore(rows.length === PAGE);
  }, [id, msgs]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim(); if (!body) return;
    setDraft(''); setErr('');
    const { data, error } = await createClient().from('messages').insert({ match_id: id, body }).select('id, sender_id, body, created_at').single();
    if (error) { setDraft(body); return setErr('Message not sent. If you were blocked or unmatched, this chat is closed.'); }
    setMsgs((list) => (list.some((x) => x.id === data.id) ? list : [...list, data as Msg]));
  }

  if (other === undefined) return <p className="meta">Loading…</p>;
  if (other === null) return <div className="empty"><b>This chat is closed</b><Link href="/matches">Back to matches</Link></div>;
  return (
    <>
      <div className="top">
        <Link className="back" href="/matches" aria-label="Back to matches"><IconBack /></Link>
        <Link className="item" style={{ boxShadow: 'none', padding: 0 }} href={`/people/${other.other_id}`}>
          <Avatar name={other.first_name} url={other.photo_path ? urls[other.photo_path] : undefined} size={40} />
          <span><b>{other.first_name}</b><small>{other.next_shared ? `Same city · ${fmtDate(other.next_shared)}` : 'Matched'}</small></span>
        </Link>
      </div>
      <div className="msgs">
        {more && <button className="btn small ghost" style={{ alignSelf: 'center' }} onClick={loadEarlier}>Load earlier messages</button>}
        <div className="b sys">You matched. Keep first meetups in public places, and tell a friend or someone you work with where you&apos;re going.</div>
        {msgs.map((m) => <div key={m.id} className={`b${m.sender_id === me ? ' me' : ''}`}>{m.body}</div>)}
        {err && <div className="note warn" role="alert">{err}</div>}
        <div ref={bottom} />
      </div>
      <form className="composer" onSubmit={send}>
        <label className="sr" htmlFor="msg">Message {other.first_name}</label>
        <input id="msg" autoComplete="off" maxLength={2000} placeholder={`Message ${other.first_name}`} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button aria-label="Send"><IconSend /></button>
      </form>
    </>
  );
}
