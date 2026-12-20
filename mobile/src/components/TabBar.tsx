// Native twin of components/TabBar.tsx: the floating dark bar with Crossroads, Discover, Messages and Me. The current
// tab is a blue pill; every tab shows its icon and name (design review 17 Dec), with a dot for unread messages or new
// crossroads. Screens leave TAB_SPACE below their content so the last row scrolls clear of the bar.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { unreadChats, type UnreadRow } from '../../../lib/unread';
import { supabase } from '../lib/supabase';
import { ownChannel } from '../lib/realtime';
import { useSession } from '../lib/session';
import Press from './Press';
import { IconCards, IconChat, IconCross, IconMe } from './Icons';
import { C } from '../lib/motionTokens';

const TABS = [
  { href: '/', label: 'Crossroads', Icon: IconCross },
  { href: '/discover', label: 'Discover', Icon: IconCards },
  { href: '/matches', label: 'Messages', Icon: IconChat },
  { href: '/settings', label: 'Me', Icon: IconMe },
] as const;

// Space a screen leaves under its content: the bar's height, its gap above the home indicator, and breathing room.
export const tabSpace = (bottomInset: number) => Math.max(bottomInset, 12) + 6 + 64 + 24;

export default function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const uid = session?.user.id;
  const [unread, setUnread] = useState(0);
  const [newCross, setNewCross] = useState(false);
  useEffect(() => {
    if (!uid) return;
    const load = () => {
      // Unread conversations, not notifications: a new match, two messages and a plan from one person are one chat to read.
      // A "Did you meet?" question is not something new to read (lib/unread).
      supabase.from('notifications').select('match_id, kind').is('read_at', null).not('match_id', 'is', null)
        .then(({ data }) => { const n = unreadChats(data as UnreadRow[] | null).size; setUnread(n); Notifications.setBadgeCountAsync(n).catch(() => {}); });   // the app icon's number follows it
      supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null).eq('kind', 'crossroad')
        .then(({ count }) => setNewCross((count ?? 0) > 0));
    };
    load();
    const ch = ownChannel('notif-' + uid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [uid]);
  return (
    <View style={[s.bar, { bottom: Math.max(insets.bottom, 12) + 6 }]} accessibilityRole="tablist">
      {TABS.map(({ href, label, Icon }) => {
        const on = href === '/' ? path === '/' : path.startsWith(href);
        const dot = (href === '/matches' && unread > 0) || (href === '/' && newCross);
        return (
          <Press key={href} onPress={() => { if (!on) router.replace(href); }} accessibilityRole="tab" accessibilityState={{ selected: on }}
            accessibilityLabel={label + (dot ? (href === '/' ? ', new crossroads' : `, ${unread} unread`) : '')} style={[s.tab, on && s.on]}>
            <View style={s.col}><Icon color={on ? '#fff' : '#d4d4da'} /><Text style={[s.label, !on && s.labelOff]} numberOfLines={1}>{label}</Text></View>
            {dot && !on && <View style={s.dot} />}
          </Press>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { position: 'absolute', left: 12, right: 12, height: 64, borderRadius: 999, backgroundColor: C.navy, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 6, shadowColor: C.navy, shadowOpacity: 0.28, shadowRadius: 20, shadowOffset: { width: 0, height: 16 }, elevation: 10 },
  tab: { flex: 1, height: 52, borderRadius: 999, marginHorizontal: 2, justifyContent: 'center', alignItems: 'center' },
  on: { backgroundColor: C.blue },
  col: { alignItems: 'center', gap: 2 },
  label: { color: '#fff', fontWeight: '700', fontSize: 11 },
  labelOff: { color: '#b9b9c2', fontWeight: '600' },
  dot: { position: 'absolute', top: 10, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: '#7f95ff' },
});
