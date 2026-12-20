// "How you appear in Discover" (approved 19 Dec): each of your photos at this phone's screen shape, cropped and worded
// exactly as Discover shows it (lib/discoverPhoto), so you can reorder photos if the words cover your face.
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layerFor, photoFit } from '../../../lib/discoverPhoto';
import { roleLine } from '../../../lib/overlap';
import type { Card } from '../../../lib/format';
import { deckLayout } from './SwipeDeck';
import { usePhotoUrls } from '../lib/photos';
import { C, F } from '../lib/motionTokens';

export default function DiscoverStrip({ card }: { card: Card }) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const L = deckLayout(H, insets.bottom);
  const paths = (card.photo_paths ?? []).slice(0, 6);
  const urls = usePhotoUrls(paths);
  const [shapes, setShapes] = useState<Record<string, number>>({});
  useEffect(() => {
    for (const p of paths) { const u = urls[p]; if (u && shapes[u] === undefined) Image.getSize(u, (w, h) => setShapes((m) => ({ ...m, [u]: w / h })), () => setShapes((m) => ({ ...m, [u]: 0 }))); }
  }, [paths.map((p) => urls[p]).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const mw = Math.floor((W - 32 - 16) / 3), k = mw / W, mh = Math.round(H * k);
  const role = roleLine(card.role_title, card.role_category);
  if (!paths.length) return <Text style={s.note}>Add a photo to see how you appear in Discover.</Text>;
  return (
    <View style={s.wrap} accessibilityLabel="How you appear in Discover">
      <Text style={s.k}>HOW YOU APPEAR IN DISCOVER</Text>
      <View style={s.row}>
        {paths.map((p, i) => {
          const u = urls[p]; const fit = u && shapes[u] ? photoFit(shapes[u], 1) : 'fill';
          const layer = layerFor(i, false);   // shared days differ for each member; Preview shows the rest
          return (
            <View key={p} style={{ width: mw, gap: 4 }}>
              <View style={[s.phone, { width: mw, height: mh }]}>
                {u ? (fit === 'fill' ? <Image source={{ uri: u }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  : <Image source={{ uri: u }} resizeMode="cover" style={{ position: 'absolute', left: 16 * k, top: (insets.top + 92) * k, width: (W - 32) * k, aspectRatio: 4 / 5, borderRadius: 24 * k }} />) : null}
                <LinearGradient colors={['rgba(8,12,26,0)', 'rgba(8,12,26,0.78)', 'rgba(8,12,26,0.96)']} locations={[0, 0.42, 0.78]}
                  style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: (L.small ? 420 : 560) * k }} />
                <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, bottom: L.text * k, gap: 2 }}>
                  <Text style={[s.name, { fontSize: (layer === 'identity' ? (L.small ? 38 : 46) : 26) * k }]} numberOfLines={1}>{card.first_name} <Text style={{ fontSize: 20 * k }}>{card.age}</Text></Text>
                  {layer === 'identity' && role ? <Text style={[s.small, { fontSize: 16 * k }]} numberOfLines={1}>{role}</Text> : null}
                  {layer === 'identity' && card.bio ? <Text style={[s.quote, { fontSize: 19 * k, lineHeight: 25 * k }]} numberOfLines={L.small ? 1 : 2}>“{card.bio}”</Text> : null}
                </View>
                <View style={[s.btns, { bottom: L.actions * k, gap: 20 * k }]}>
                  <View style={{ width: 60 * k, height: 60 * k, borderRadius: 30 * k, backgroundColor: '#fff' }} />
                  <View style={{ width: 90 * k, height: 44 * k, borderRadius: 22 * k, backgroundColor: 'rgba(255,255,255,.2)' }} />
                  <View style={{ width: 66 * k, height: 66 * k, borderRadius: 33 * k, backgroundColor: C.blue }} />
                </View>
              </View>
              <Text style={s.cap}>Photo {i + 1}{fit === 'card' ? ' · shown as a card' : ''}</Text>
            </View>
          );
        })}
      </View>
      <Text style={s.note}>Exact crop and where the words sit on this phone. If the words cover your face, move a different photo first in Edit.</Text>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { gap: 10, marginBottom: 16 },
  k: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, color: C.mute },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  phone: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#141a2e' },
  name: { fontFamily: F.display, color: '#fff' },
  small: { color: 'rgba(255,255,255,.9)', fontWeight: '600' },
  quote: { fontFamily: F.displayItalic, color: '#fff' },
  btns: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  cap: { fontSize: 12, fontWeight: '700', color: C.mute },
  note: { fontSize: 13, color: C.mute, lineHeight: 19 },
});
