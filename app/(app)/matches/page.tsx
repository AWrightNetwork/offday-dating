'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import Skeleton from '@/components/Skeleton';
import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import SwipeRow from '@/components/SwipeRow';
import ActionMenu from '@/components/ActionMenu';
import PushToggle from '@/components/PushToggle';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { usePhotoFailed } from '@/components/usePhotoFailed';
import { fmtDate, localDateOf } from '@/lib/format';
import { unreadChats, type UnreadRow } from '@/lib/unread';

type M = { match_id: string; other_id: string; first_name: string; photo_path: string | null; last_body: string | null;
  last_from_me: boolean | null; unread: boolean; next_shared: string | null };
type Ended = { match_id: string; other_id: string; first_name: string; ended_at: string };

export default function Matches() {
  const [rows, setRows] = useState<M[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [ended, setEnded] = useState<Ended[]>([]);
  const [muted, setMuted] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ row: M; start: 'menu' | 'report' | 'confirm-unmatch' } | null>(null);
  const load = useCallback(() => {
    const sb = createClient();
    // my_matches also counts an unanswered "Did you meet?" as unread; the dot follows lib/unread instead, like the tab badge.
    Promise.all([
      sb.rpc('my_matches'),
      sb.from('notifications').select('match_id, kind').is('read_at', null).not('match_id', 'is', null),
    ]).then(([{ data, error }, { data: notes }]) => {
      // A failed load is said plainly, as in the app, never shown as "No matches yet" (31 Dec review).
      if (error) { setLoadErr('Could not load your matches. Try again shortly.'); setRows((r) => r ?? []); return; }
      setLoadErr(null);
      const fresh = unreadChats(notes as UnreadRow[] | null);
      setRows(((data ?? []) as M[]).map((r) => ({ ...r, unread: r.unread && fresh.has(r.match_id) })));
    });
    sb.rpc('ended_matches').then(({ data }) => setEnded((data ?? []) as Ended[]));
    sb.from('match_mutes').select('match_id').then(({ data }) => setMuted(new Set((data ?? []).map((d) => d.match_id as string))));
  }, []);
  useEffect(load, [load]);
  const urls = usePhotoUrls((rows ?? []).map((r) => r.photo_path));
  const { shown, watch } = usePhotoFailed();   // a photo that fails shows the letter

  async function toggleMute(r: M) {
    const sb = createClient();
    if (muted.has(r.match_id)) await sb.from('match_mutes').delete().eq('match_id', r.match_id);
    else await sb.from('match_mutes').insert({ match_id: r.match_id });
    load();
  }
  async function markRead(r: M) {
    await createClient().rpc('mark_match_read', { target_match: r.match_id });
    setRows((list) => (list ?? []).map((x) => (x.match_id === r.match_id ? { ...x, unread: false } : x)));
  }

  const fresh = (rows ?? []).filter((r) => !r.last_body);
  const convos = (rows ?? []).filter((r) => r.last_body);
  return (
    <>
      <h1 className="screen-title">Messages</h1>
      <PushToggle compact />
      {loadErr && <div className="note warn" role="alert">{loadErr} <button className="btn small ghost" onClick={load}>Try again</button></div>}
      {rows === null ? <Skeleton kind="rows" /> : loadErr && rows.length === 0 ? null : rows.length === 0 && ended.length === 0 ? (
        <div className="empty"><b>No matches yet</b>When you and someone both like each other, they show up here.
          {/* An empty screen with a next step (31 Dec): people on your route are where matches come from. */}
          <div style={{ marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link className="btn small" href="/discover">Go to Discover</Link>
            <Link className="btn small ghost" href="/crossroads">See your Crossroads</Link>
          </div></div>
      ) : (
        <>
          {fresh.length > 0 && (
            <>
              <div className="section-label">NEW MATCHES</div>
              <div className="newmatches">
                {fresh.map((r) => (
                  <Link key={r.match_id} href={`/matches/${r.match_id}`}>
                    <span className="ring">{r.photo_path && shown(urls[r.photo_path]) ? <img src={urls[r.photo_path]} alt="" {...watch(urls[r.photo_path])} /> : r.first_name.charAt(0)}</span>
                    <b>{r.first_name}</b><small>{r.next_shared ? fmtDate(r.next_shared) : 'Say hi'}</small>
                  </Link>
                ))}
              </div>
            </>
          )}
          {convos.length > 0 && <div className="section-label">CONVERSATIONS</div>}
          <div className="list">
            {convos.map((r) => (
              <SwipeRow key={r.match_id} href={`/matches/${r.match_id}`} muted={muted.has(r.match_id)}
                onMute={() => toggleMute(r)} onRead={() => markRead(r)}
                onUnmatch={() => setMenu({ row: r, start: 'confirm-unmatch' })} onReport={() => setMenu({ row: r, start: 'report' })}
                onMenu={() => setMenu({ row: r, start: 'menu' })}>
                <Avatar name={r.first_name} url={r.photo_path ? urls[r.photo_path] : undefined} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{r.first_name}{muted.has(r.match_id) && <span className="meta" style={{ fontSize: 12 }}> · muted</span>}</b>
                  <small style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: r.unread ? 700 : 500, color: r.unread ? 'var(--ink)' : undefined }}>
                    {`${r.last_from_me ? 'You: ' : ''}${r.last_body}`}
                  </small>
                  {r.next_shared && <small style={{ color: 'var(--blue-ink)', fontWeight: 700 }}>Same city · {fmtDate(r.next_shared)}</small>}
                </span>
                {r.unread && <span className="dot" aria-label="Unread" />}
              </SwipeRow>
            ))}
          </div>
          {convos.length > 0 && <p className="meta" style={{ textAlign: 'center', marginTop: 14 }}>Swipe a conversation left for options, right to mark it read.</p>}
          {ended.length > 0 && (
            <>
              <div className="section-label" style={{ marginTop: 22 }}>ENDED</div>
              <div className="list">
                {ended.map((r) => (
                  <Link key={r.match_id} className="item ended" href={`/matches/${r.match_id}`}>
                    <Avatar name={r.first_name} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b>{r.first_name}</b>
                      <small style={{ display: 'block' }}>Chat ended {fmtDate(localDateOf(r.ended_at))} · You can still report</small>
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {menu && <ActionMenu open onClose={() => { setMenu(null); load(); }} name={menu.row.first_name} otherId={menu.row.other_id}
        matchId={menu.row.match_id} startWith={menu.start} />}
    </>
  );
}
