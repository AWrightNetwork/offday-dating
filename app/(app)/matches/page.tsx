'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Avatar from '@/components/Avatar';
import { usePhotoUrls } from '@/components/usePhotoUrls';
import { fmtDate } from '@/lib/format';

type M = { match_id: string; other_id: string; first_name: string; photo_path: string | null; last_body: string | null;
  last_from_me: boolean | null; unread: boolean; next_shared: string | null };

export default function Matches() {
  const [rows, setRows] = useState<M[] | null>(null);
  useEffect(() => { createClient().rpc('my_matches').then(({ data }) => setRows((data ?? []) as M[])); }, []);
  const urls = usePhotoUrls((rows ?? []).map((r) => r.photo_path));
  return (
    <>
      <h1>Matches</h1>
      <p className="sub">Mutual likes. Plan the off day.</p>
      {rows === null ? <p className="meta">Loading…</p> : rows.length === 0 ? (
        <div className="empty"><b>No matches yet</b>When you and someone both like each other, they show up here.</div>
      ) : (
        <div className="list">
          {rows.map((r) => (
            <Link key={r.match_id} className="item" href={`/matches/${r.match_id}`}>
              <Avatar name={r.first_name} url={r.photo_path ? urls[r.photo_path] : undefined} />
              <span style={{ flex: 1 }}>
                <b>{r.first_name}</b>
                <small>{r.last_body ? `${r.last_from_me ? 'You: ' : ''}${r.last_body.slice(0, 60)}` : r.next_shared ? `Same city · ${fmtDate(r.next_shared)}` : 'Say hi'}</small>
              </span>
              {r.unread && <span className="dot" aria-label="Unread" />}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
