'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { unreadChats, type UnreadRow } from '@/lib/unread';
import { IconCards, IconCross, IconChat, IconMe } from './icons';

const TABS = [
  { href: '/crossroads', label: 'Crossroads', Icon: IconCross },
  { href: '/discover', label: 'Discover', Icon: IconCards },
  { href: '/matches', label: 'Messages', Icon: IconChat },
  { href: '/me', label: 'Me', Icon: IconMe },
];

export default function TabBar({ userId }: { userId: string }) {
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const [newCross, setNewCross] = useState(false);
  useEffect(() => {
    const sb = createClient();
    const load = () => {
      // Unread conversations, not notifications: a new match, two messages and a plan from one person are one chat to read.
      // A "Did you meet?" question is not something new to read (lib/unread).
      sb.from('notifications').select('match_id, kind').is('read_at', null).not('match_id', 'is', null)
        .then(({ data }) => setUnread(unreadChats(data as UnreadRow[] | null).size));
      sb.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null).eq('kind', 'crossroad')
        .then(({ count }) => setNewCross((count ?? 0) > 0));
    };
    load();
    const ch = sb.channel(`notif-${userId}:${Math.random().toString(36).slice(2, 10)}`)   // unique: two tab bars must never share a channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, load)
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [userId]);
  // Home-screen icon badge mirrors the unread count (where the device supports it).
  useEffect(() => {
    const n = navigator as Navigator & { setAppBadge?: (c: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (unread > 0) n.setAppBadge?.(unread).catch(() => {}); else n.clearAppBadge?.().catch(() => {});
  }, [unread]);
  const inChat = /^\/matches\/.+/.test(path); // the chat screen has its own composer on phones
  return (
    <>
      <nav className="side" aria-label="Main">
        <Link href="/crossroads" className="side-brand" aria-label="Off Day Dating home"><img src="/brand/wordmark.png" alt="Off Day Dating" width={176} height={32} /></Link>
        {TABS.map(({ href, label, Icon }) => {
          const on = path.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={on ? 'page' : undefined}>
              <Icon /><span>{label}</span>
              {href === '/matches' && unread > 0 && <span className="count" aria-label={`${unread} unread`}>{unread}</span>}
              {href === '/crossroads' && newCross && !on && <span className="count" aria-label="New crossroads">New</span>}
            </Link>
          );
        })}
        <div className="side-foot"><Link href="/safety">Safety</Link> · <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link></div>
      </nav>
      {!inChat && (
        <nav className="tabs" aria-label="Main">
          {TABS.map(({ href, label, Icon }) => {
            const on = path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={on ? 'page' : undefined} aria-label={label}>
                <Icon /><span className="tab-label">{label}</span>
                {href === '/matches' && unread > 0 && !on && <span className="unread" aria-label={`${unread} unread`} />}
                {href === '/crossroads' && newCross && !on && <span className="unread" aria-label="New crossroads" />}
              </Link>
            );
          })}
        </nav>
      )}
    </>
  );
}
