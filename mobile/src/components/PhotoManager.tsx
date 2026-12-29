// Native twin of components/PhotoManager.tsx: up to 6 photos, first is the main one, remove with a confirm step.
// Like the web, every photo is re-encoded on the phone before upload (resized to 1600 px, JPEG), so location and
// camera details (EXIF) never leave the device. Same `photos` bucket and table, same paths.
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import CachedPhoto from './Photo';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import Press from './Press';
import { supabase } from '../lib/supabase';
import { usePhotoUrls } from '../lib/photos';
import { movePhoto, changedPositions } from '../../../lib/photoOrder';
import { fileRemoved } from '../../../lib/photoRemove';
import { C } from '../lib/motionTokens';
import { PAUSED_ACTION } from '../../../lib/pause';
import { usePauseState } from '../lib/pauseState';

type Photo = { id: string; storage_path: string; position: number };
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });

export default function PhotoManager({ uid, onCount }: { uid: string; onCount?: (n: number) => void }) {
  const { paused } = usePauseState();   // emergency pause: no new photos; removing and reordering still work
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [msg, setMsg] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [ordering, setOrdering] = useState<string | null>(null);   // the photo whose order options are open
  const urls = usePhotoUrls(photos.map((p) => p.storage_path));
  const load = useCallback(() => supabase.from('photos').select('id, storage_path, position').order('position').then(({ data }) => setPhotos((data ?? []) as Photo[])), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { onCount?.(photos.length); }, [photos.length, onCount]);

  async function add() {
    if (paused) { setMsg(PAUSED_ACTION); return; }
    const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false });
    if (pick.canceled || !pick.assets?.[0]) return;
    setMsg('Uploading…');
    try {
      const a = pick.assets[0];
      const longest = Math.max(a.width || 0, a.height || 0);
      const clean = await manipulateAsync(a.uri, longest > 1600 ? [{ resize: a.width >= a.height ? { width: 1600 } : { height: 1600 } }] : [], { compress: 0.86, format: SaveFormat.JPEG });
      const body = await (await fetch(clean.uri)).arrayBuffer();
      const id = uuid(); const path = `${uid}/${id}.jpg`;
      const up = await supabase.storage.from('photos').upload(path, body, { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
      const pos = photos.length;   // positions stay 0..n-1 (reordering and removing renumber), so this is always last and within 0–5
      const ins = await supabase.from('photos').insert({ id, user_id: uid, storage_path: path, position: pos });
      if (ins.error) { await supabase.storage.from('photos').remove([path]); throw ins.error; }
      setMsg(''); load();
    } catch { setMsg('Upload failed. Try a different photo.'); }
  }
  // Main photo and order: saved at once, shown at once (the first photo is the main one everywhere).
  async function move(p: Photo, to: number) {
    setOrdering(null);
    const next = movePhoto(photos, p.id, to);
    const changes = changedPositions(photos, next);
    setPhotos(next);
    const results = await Promise.all(changes.map((c) => supabase.from('photos').update({ position: c.position }).eq('id', c.id)));
    if (results.some((r) => r.error)) setMsg('Could not save the new order. Try again.');
    load();
  }
  async function remove(p: Photo) {
    // The file first, and the row only once Storage says the file is gone (S35, same rule as the website).
    if (!fileRemoved(await supabase.storage.from('photos').remove([p.storage_path]), p.storage_path)) {
      setMsg('Could not remove that photo. Try again.'); load(); return;
    }
    const { error } = await supabase.from('photos').delete().eq('id', p.id);
    if (error) setMsg('Could not remove that photo. Try again.');
    else {   // close the gap, so the next photo is numbered within 0–5 and the order holds
      const rest = photos.filter((x) => x.id !== p.id);
      const renum = movePhoto(rest, rest[0]?.id ?? '', 0);
      await Promise.all(changedPositions(rest, renum).map((c) => supabase.from('photos').update({ position: c.position }).eq('id', c.id)));
    }
    load();
  }
  return (
    <View>
      <View style={s.grid}>
        {photos.map((p, i) => (
          <View key={p.id} style={s.slot}>
            {urls[p.storage_path] ? <CachedPhoto uri={urls[p.storage_path]} style={StyleSheet.absoluteFill} accessibilityLabel={i === 0 ? 'Main photo' : `Photo ${i + 1}`} /> : null}
            {i === 0 && <Text style={s.main}>Main</Text>}
            {i > 0 && confirming !== p.id && ordering !== p.id && (
              <Press onPress={() => setOrdering(p.id)} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1}: make main or move`} style={StyleSheet.absoluteFill}><View /></Press>)}
            {i > 0 && ordering !== p.id && confirming !== p.id && <Text style={s.hint}>Tap to move</Text>}
            {ordering === p.id ? (
              <View style={s.confirm} accessibilityLabel={`Order for photo ${i + 1}`}>
                <Press onPress={() => move(p, 0)} accessibilityRole="button" style={[s.small, s.wide, { backgroundColor: C.blue, borderColor: C.blue }]}><Text style={{ color: '#fff', fontWeight: '700' }}>Make main</Text></Press>
                {i > 1 && <Press onPress={() => move(p, i - 1)} accessibilityRole="button" accessibilityLabel={`Move photo ${i + 1} earlier`} style={[s.small, s.wide, { backgroundColor: '#fff' }]}><Text style={{ color: C.ink, fontWeight: '700' }}>Earlier</Text></Press>}
                {i < photos.length - 1 && <Press onPress={() => move(p, i + 1)} accessibilityRole="button" accessibilityLabel={`Move photo ${i + 1} later`} style={[s.small, s.wide, { backgroundColor: '#fff' }]}><Text style={{ color: C.ink, fontWeight: '700' }}>Later</Text></Press>}
                <Press onPress={() => setOrdering(null)} accessibilityRole="button" accessibilityLabel="Close" style={s.x}><Text style={s.xT}>✕</Text></Press>
              </View>
            ) : confirming === p.id ? (
              <View style={s.confirm} accessibilityLabel={`Remove photo ${i + 1}?`}>
                <Text style={s.confirmB}>Remove?</Text>
                <Press onPress={() => { setConfirming(null); remove(p); }} accessibilityRole="button" style={[s.small, { backgroundColor: C.warnBg }]}><Text style={{ color: C.warn, fontWeight: '700' }}>Remove</Text></Press>
                <Press onPress={() => setConfirming(null)} accessibilityRole="button" style={[s.small, { backgroundColor: '#fff' }]}><Text style={{ color: C.ink, fontWeight: '700' }}>Keep</Text></Press>
              </View>
            ) : (
              <Press onPress={() => setConfirming(p.id)} accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} style={s.x}><Text style={s.xT}>✕</Text></Press>
            )}
          </View>))}
        {photos.length < 6 && (
          <Press onPress={add} accessibilityRole="button" accessibilityLabel="Add photo" style={[s.slot, s.add]}><Text style={s.addT}>Add photo</Text></Press>)}
      </View>
      {msg ? <Text style={s.meta} accessibilityLiveRegion="polite">{msg}</Text> : null}
    </View>
  );
}
const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { width: '31%', aspectRatio: 4 / 5, borderRadius: 16, overflow: 'hidden', backgroundColor: '#e3e6ef' },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: '#c9d3ff', backgroundColor: C.tint },
  addT: { color: C.blueInk, fontWeight: '800', fontSize: 13 },
  main: { position: 'absolute', left: 8, bottom: 8, backgroundColor: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 11, fontWeight: '800', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  x: { position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,.55)', alignItems: 'center', justifyContent: 'center' },
  xT: { color: '#fff', fontWeight: '800' },
  confirm: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,.94)', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6 },
  confirmB: { fontWeight: '800', color: C.ink },
  small: { height: 34, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  meta: { color: C.mute, fontSize: 13, marginTop: 8 },
  wide: { alignSelf: 'stretch', alignItems: 'center', minHeight: 32 },
  hint: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 10, fontWeight: '700', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3, overflow: 'hidden' },
});
