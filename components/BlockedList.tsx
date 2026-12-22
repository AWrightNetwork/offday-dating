'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { fmtDate, localDateOf } from '@/lib/format';

type B = { blocked_id: string; first_name: string; blocked_at: string };

/** Me → Blocked people: unblock someone, with a confirm step. */
export default function BlockedList() {
  const [rows, setRows] = useState<B[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const load = () => createClient().rpc('my_blocks').then(({ data }) => setRows((data ?? []) as B[]));
  useEffect(() => { load(); }, []);

  async function unblock(id: string) {
    setErr('');
    const { error } = await createClient().rpc('unblock_member', { target: id });
    if (error) return setErr('That did not go through. Try again.');
    setConfirm(null); load();
  }

  if (rows === null) return <p className="meta">Loading…</p>;
  if (!rows.length) return <p className="meta">You haven&apos;t blocked anyone.</p>;
  return (
    <div className="list">
      {err && <div className="note warn" role="alert">{err}</div>}
      {rows.map((r) => (
        <div key={r.blocked_id} className="item" style={{ flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 0 }}><b>{r.first_name}</b><small style={{ display: 'block' }}>Blocked {fmtDate(localDateOf(r.blocked_at))}</small></span>
          {confirm === r.blocked_id ? (
            <span style={{ width: '100%', marginTop: 8 }}>
              <small className="meta" style={{ display: 'block', marginBottom: 8 }}>
                {r.first_name} will be able to see you again in Discover and Crossroads. Your old match and chat won&apos;t come back.
              </small>
              <button className="btn small" onClick={() => unblock(r.blocked_id)}>Unblock {r.first_name}</button>{' '}
              <button className="btn small ghost" onClick={() => setConfirm(null)}>Cancel</button>
            </span>
          ) : (
            <button className="btn small ghost" onClick={() => setConfirm(r.blocked_id)}>Unblock</button>
          )}
        </div>
      ))}
    </div>
  );
}
