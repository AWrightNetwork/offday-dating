// Settings: the native home of the web's Me → Notifications switches. Sounds (off by default), vibration for key
// moments (on by default) and Reduce motion. All saved on this device only. Wording follows the website.
import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import CachedPhoto from '../components/Photo';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/session';
import { usePhotoUrls } from '../lib/photos';
import { usePhotoFailed } from '../lib/usePhotoFailed';
import { localToday, DAY_LABEL } from '../../../lib/format';
import { roleLine } from '../../../lib/overlap';
import { OWN_SELECT, toOwnCard, type OwnRow } from '../../../lib/ownCard';
import { offDayOk } from '../../../lib/offDay';
import Press from '../components/Press';
import TabBar, { tabSpace } from '../components/TabBar';
import { SITE_URL } from '../lib/supabase';
import { CONTACT_EMAIL } from '../../../lib/legal';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buzz, hapticsOn, play, setHaptics, setSound, soundOn } from '../lib/feedback';
import { phoneReducesMotion, setAppReducedMotion, useReducedMotion } from '../lib/motion';
import { C, F } from '../lib/motionTokens';
import { SWITCH_WEB } from '../lib/switchStyle';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';
import StatusScrim from '../components/StatusScrim';

function Row({ title, note, value, onChange, disabled }: { title: string; note: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={s.row}>
      <View style={{ flex: 1, gap: 2 }}><Text style={s.title}>{title}</Text><Text style={s.note}>{note}</Text></View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={title}
        trackColor={{ true: C.blue, false: C.switchOff }} thumbColor="#fff" {...SWITCH_WEB} />
    </View>
  );
}

function Nav({ to, title, note, line }: { to: '/me/profile' | '/route' | '/me/privacy' | '/me/blocked' | '/me/account'; title: string; note: string; line?: boolean }) {
  return (
    <Press onPress={() => router.push(to)} accessibilityRole="button" style={[s.navRow, line && s.navLine]}>
      <View style={{ flex: 1 }}><Text style={s.title}>{title}</Text><Text style={s.note}>{note}</Text></View>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#8a8d9c" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><Path d="M9 6l6 6-6 6" /></Svg></Press>);
}

type Stop = { stop_date: string; day_type: string; city: { name: string } | null };
const SHORT = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d));
  return `${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][dt.getUTCDay()]}, ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][m - 1]} ${d}`; };

/** You, at the top of Me (stage 5): your main photo with your name on it, Preview and Edit profile, and your next
 *  travel days. Everything below it on the screen is unchanged. */
function You() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [row, setRow] = useState<OwnRow | null>(null);
  const [first, setFirst] = useState<string[]>([]);
  const [stops, setStops] = useState<Stop[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    supabase.from('profiles').select(OWN_SELECT).eq('id', uid).single().then(({ data }) => data && setRow(data as unknown as OwnRow));
    supabase.from('photos').select('storage_path').order('position').limit(1).then(({ data }) => setFirst(((data ?? []) as { storage_path: string }[]).map((x) => x.storage_path)));
    supabase.from('stops').select('stop_date, day_type, city:cities(name)').gte('stop_date', localToday()).order('stop_date').limit(3)
      .then(({ data }) => setStops((data ?? []) as unknown as Stop[]));
  }, [uid]);
  const urls = usePhotoUrls(first);
  const { shown, fail } = usePhotoFailed();   // a photo that fails shows the letter
  const card = row ? toOwnCard(row, first, localToday()) : null;
  const photo = first[0] ? urls[first[0]] : undefined;
  const role = card ? roleLine(card.role_title, card.role_category) : '';
  return (
    <View style={{ gap: 12 }}>
      <View style={s.hero}>
        {shown(photo) ? <CachedPhoto uri={photo} style={StyleSheet.absoluteFill} accessibilityLabel="Your main photo" perfLabel="me hero" onError={() => fail(photo)} />
          : <Text style={s.heroIni}>{card?.first_name.charAt(0) ?? ''}</Text>}
        <LinearGradient pointerEvents="none" colors={['rgba(8,12,26,0)', 'rgba(8,12,26,0.85)']} locations={[0, 0.7]} style={s.heroFade} />
        <Press onPress={() => router.push('/me/preview')} accessibilityRole="button" accessibilityLabel="Preview my profile" style={s.preview}>
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round"><Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><Circle cx={12} cy={12} r={3} /></Svg>
          <Text style={s.previewT}>Preview</Text></Press>
        {card ? <View style={s.heroText}>
          <Text style={s.heroName}>{card.first_name} <Text style={s.heroAge}>{card.age}</Text></Text>
          {(role || card.home_city) ? <Text style={s.heroRole}>{[role, card.home_city].filter(Boolean).join(' · ')}</Text> : null}
          {card.verified ? <View><Text style={s.checked}>Work checked</Text></View> : null}
        </View> : null}
      </View>
      <Press onPress={() => router.push('/me/profile')} accessibilityRole="button" style={s.editBtn}><Text style={s.editT}>Edit profile</Text></Press>
      {/* Members who joined before the written prompt was required (31 Dec): a gentle nudge, nothing blocked. */}
      {card && !offDayOk(card.bio) ? <Press onPress={() => router.push('/me/profile')} accessibilityRole="button" accessibilityLabel="Add your perfect off day" style={s.nudge}>
        <Text style={s.nudgeB}>Add your perfect off day</Text>
        <Text style={s.nudgeT}>It’s the first thing people read on your profile, and the easiest thing for them to message you about.</Text>
        <Text style={s.nudgeGo}>Write yours</Text></Press> : null}
      <View style={s.group}>
        <View style={s.schedHead}><Text style={s.k}>MY TRAVEL SCHEDULE</Text>
          <Press onPress={() => router.push('/route')} accessibilityRole="button" accessibilityLabel="Edit my travel schedule" style={s.schedEdit}><Text style={s.link}>Edit</Text></Press></View>
        {stops === null ? null : stops.length === 0 ? <Text style={[s.note, { paddingVertical: 8 }]}>No dates coming up. Add where you’ll be.</Text>
          : stops.map((x, n) => (
            <View key={x.stop_date} style={[s.stop, n > 0 && s.navLine]}>
              <Text style={s.stopDate}>{SHORT(x.stop_date)}</Text>
              <Text style={s.stopCity} numberOfLines={1}>{x.city?.name ?? ''}</Text>
              <Text style={[s.stopKind, x.day_type === 'off' && { color: C.blueInk }]}>{DAY_LABEL[x.day_type as keyof typeof DAY_LABEL] ?? ''}</Text>
            </View>))}
        <View style={s.lockRow}>
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={C.mute} strokeWidth={2.2} strokeLinecap="round"><Rect x={5} y={11} width={14} height={10} rx={2} /><Path d="M8 11V8a4 4 0 018 0v3" /></Svg>
          <Text style={[s.note, { flex: 1, fontSize: 12 }]}>Private. Others only see the days you share a city with them.</Text></View>
      </View>
    </View>
  );
}

export default function Settings() {
  const [snd, setS] = useState(soundOn());
  const [hap, setH] = useState(hapticsOn());
  const reduced = useReducedMotion();
  const phone = phoneReducesMotion();
  const insets = useSafeAreaInsets();
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => { setS(soundOn()); setH(hapticsOn()); pushState().then(setPush).catch(() => setPush('unavailable')); }, []);
  async function togglePush(v: boolean) {
    if (v) { setPush(await enablePush().catch(() => 'unavailable' as const)); }
    else { await disablePush(); setPush('off'); }
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
    <ScrollView contentContainerStyle={[s.wrap, { paddingTop: insets.top + 8, paddingBottom: tabSpace(insets.bottom) }]}>
      <Text style={s.h1} accessibilityRole="header">Me</Text>
      <You />
      <View style={[s.group, { marginTop: 12, paddingHorizontal: 0, paddingVertical: 0 }]}>
        <Nav to="/me/privacy" title="Privacy" note="Hide from your tour or company, reveal your city on the day, snooze." />
        <Nav to="/me/blocked" title="Blocked people" note="See who you blocked and unblock them." line />
      </View>
      <Text style={[s.h, { marginTop: 18 }]}>Notifications and feel</Text>
      <View style={s.group}>
      {/* Always in place (disabled until the phone's setting is known) so the rows below never jump under a finger. */}
      <Row title="Notifications" value={push === 'on' || push === 'waiting'} disabled={push === null || push === 'denied' || push === 'unavailable'} onChange={togglePush}
        note={push === 'denied' ? 'Notifications are blocked for Off Day. Turn them on in your phone’s settings.'
          : push === 'waiting' ? 'Not arriving yet. Your phone allows them, but we haven’t finished setting them up on our side. They’ll start on their own once that’s done.'
          : push === 'unavailable' ? 'Notifications aren’t available on this phone yet.'
          : 'Matches, messages and off-day plans. Message text never shows on your lock screen.'} />
      <Row title="Sounds" note="Soft sounds for likes, messages and saves, and a chime when you match. Follows your phone’s silent switch."
        value={snd} onChange={(v) => { setS(v); setSound(v); if (v) play('match', true); }} />
      {snd && <View style={s.try}><Text style={s.note}>Hear them:</Text>
        {(['like', 'msg', 'match'] as const).map((e) => (
          <Press key={e} onPress={() => play(e, true)} accessibilityRole="button" style={s.tryBtn}>
            <Text style={s.tryT}>{e === 'like' ? 'Like' : e === 'msg' ? 'Message' : 'Match'}</Text></Press>))}</View>}
      <Row title="Vibration" note="A tap when you match, when something goes wrong, and for urgent alerts."
        value={hap} onChange={(v) => { setH(v); setHaptics(v); if (v) buzz('match', true); }} />
      <Row title="Reduce motion" note={phone ? 'Already on from your phone’s settings.' : 'Fades instead of sliding and zooming, on this device.'}
        value={reduced} disabled={phone} onChange={(v) => setAppReducedMotion(v)} />
      </View>
      <Text style={[s.h, { marginTop: 18 }]}>Help and safety</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
        {([['safety', 'Safety tips and policy'], ['terms', 'Terms'], ['privacy', 'Privacy']] as const).map(([p, t]) => (
          <Press key={p} onPress={() => Linking.openURL(`${SITE_URL}/${p}`)} accessibilityRole="link" style={{ minHeight: 40, justifyContent: 'center' }}><Text style={s.link}>{t}</Text></Press>))}
        <Press onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} accessibilityRole="link" style={{ minHeight: 40, justifyContent: 'center' }}><Text style={s.link}>{CONTACT_EMAIL}</Text></Press>
      </View>
      <Text style={[s.h, { marginTop: 18 }]}>Account</Text>
      <View style={[s.group, { paddingHorizontal: 0, paddingVertical: 0 }]}><Nav to="/me/account" title="Account" note="Sign out, or delete your account." /></View>
    </ScrollView>
      <StatusScrim />
    <TabBar />
    </View>
  );
}

const s = StyleSheet.create({
  nudge: { backgroundColor: C.soft, borderRadius: 16, padding: 16, gap: 4 },
  nudgeB: { fontSize: 16, fontWeight: '800', color: C.ink },
  nudgeT: { fontSize: 15, lineHeight: 21, color: C.ink },
  nudgeGo: { fontSize: 15, fontWeight: '800', color: C.blueInk, marginTop: 4 },
  wrap: { paddingHorizontal: 16, gap: 4 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 64 },
  navLine: { borderTopWidth: 1, borderTopColor: '#eeece6' },
  group: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 4 },
  hero: { height: 340, borderRadius: 24, overflow: 'hidden', backgroundColor: '#5a6488', alignItems: 'center', justifyContent: 'center' },
  heroIni: { fontSize: 110, fontWeight: '800', color: 'rgba(255,255,255,.55)' },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 190 },
  preview: { position: 'absolute', top: 14, right: 14, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: 'rgba(255,255,255,.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,.3)', flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewT: { color: '#fff', fontSize: 13, fontWeight: '700' },
  heroText: { position: 'absolute', left: 18, right: 18, bottom: 18, gap: 4 },
  heroName: { fontFamily: F.display, fontSize: 34, color: '#fff', lineHeight: 40 },
  heroAge: { fontFamily: undefined, fontSize: 20, fontWeight: '600', color: 'rgba(255,255,255,.78)' },
  heroRole: { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,.92)' },
  checked: { alignSelf: 'flex-start', marginTop: 4, backgroundColor: C.goodBg, color: C.good, fontSize: 12, fontWeight: '800', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  editBtn: { height: 52, borderRadius: 16, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  editT: { color: '#fff', fontSize: 16, fontWeight: '800' },
  k: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: C.mute },
  schedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 },
  schedEdit: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  stopDate: { width: 92, fontSize: 11, fontWeight: '800', letterSpacing: 1, color: C.mute },
  stopCity: { flex: 1, fontFamily: F.display, fontSize: 19, color: C.ink },
  stopKind: { fontSize: 13, fontWeight: '700', color: C.mute },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4, paddingBottom: 10 },
  link: { color: C.blueInk, fontWeight: '700', fontSize: 14 },
  h1: { fontFamily: F.display, fontSize: 32, letterSpacing: -0.5, color: C.ink, marginBottom: 10 },
  signOut: { marginTop: 24, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', height: 52 },
  signOutT: { color: C.blueInk, fontWeight: '700', fontSize: 16 },
  h: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: C.mute, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderTopColor: '#eeece6', minHeight: 64 },
  title: { fontSize: 16, fontWeight: '700', color: C.ink },
  note: { fontSize: 13, color: C.mute, lineHeight: 18 },
  try: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  tryBtn: { paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.tint, justifyContent: 'center' },
  tryT: { color: C.blueInk, fontWeight: '700' },
});
