// Native twin of components/CityPicker.tsx: type-ahead search over the world city list (search_cities), same
// labels and "Counts as" metro note as the web. When suggestions open, the field and the list are scrolled above the
// keyboard (on a small phone the list used to open under it).
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type HostInstance } from 'react-native';
import Press from './Press';
import { supabase } from '../lib/supabase';
import { makeCityLookup, type CityRow } from '../../../lib/cityLookup';
import { useReveal } from '../lib/reveal';
import { cityLabel } from '../../../lib/cityLabel';
import { C } from '../lib/motionTokens';

type Hit = { id: number; name: string; region: string | null; country: string; metro_name: string | null };
// One request for all the city fields on a screen, kept for the session (lib/cityLookup).
const cityById = makeCityLookup(async (ids) => ((await supabase.from('cities').select('id, name, region, country').in('id', ids)).data ?? []) as CityRow[]);

export default function CityPicker({ value, onChange, label, placeholder = 'Search any city' }: {
  value: number | null; onChange: (id: number | null) => void; label: string; placeholder?: string;
}) {
  const [text, setText] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [searched, setSearched] = useState(false);   // a search finished for what's typed now
  const typed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wrap = useRef<HostInstance>(null);
  const reveal = useReveal();
  useEffect(() => {
    if (hits.length === 0) return;
    const f = requestAnimationFrame(() => reveal(wrap.current));   // after the list has been laid out
    return () => cancelAnimationFrame(f);
  }, [hits.length, reveal]);
  useEffect(() => {
    if (!value) { if (!typed.current) setText(''); typed.current = false; return; }   // keep what they're typing
    cityById(value).then((c) => { if (c) setText(cityLabel(c as Hit)); });
  }, [value]);
  function search(q: string) {
    setText(q); clearTimeout(timer.current);
    setSearched(false);
    if (value) { typed.current = true; onChange(null); }   // typed text is not a city until a suggestion is picked (it used to keep the old one)
    if (q.trim().length < 2) { setHits([]); return; }
    timer.current = setTimeout(async () => {
      const { data } = await supabase.rpc('search_cities', { q: q.trim(), max_results: 8 });
      setHits((data ?? []) as Hit[]); setSearched(true);
    }, 160);
  }
  return (
    <View style={s.wrap} ref={wrap} collapsable={false}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.input} value={text} onChangeText={search} placeholder={placeholder} placeholderTextColor="#9a9db0" accessibilityLabel={label} autoCorrect={false} selectTextOnFocus testID={`city-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`} />
      {hits.length > 0 && (
        <View style={s.list} accessibilityRole="list">
          {hits.map((h) => (
            <Press key={h.id} accessibilityRole="button" onPress={() => { onChange(h.id); setText(cityLabel(h)); setHits([]); }} style={s.hit}>
              <Text style={s.hitB}>{h.name} <Text style={s.hitS}>{cityLabel(h).slice(h.name.length + 2)}</Text></Text>
              {h.metro_name ? <Text style={s.hitS}>Counts as {h.metro_name}</Text> : null}
            </Press>))}
        </View>)}
      {!value && searched && hits.length === 0 && text.trim().length >= 2 ? <Text style={s.hitS}>No match. Try the nearest big city.</Text>
        : !value && hits.length > 0 ? <Text style={s.hitS}>Pick your city from the list.</Text> : null}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { marginBottom: 12, gap: 6 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink },
  input: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink },
  list: { borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', overflow: 'hidden' },
  hit: { paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: '#eceef4' },
  hitB: { fontWeight: '700', color: C.ink, fontSize: 15 }, hitS: { fontWeight: '400', color: C.mute, fontSize: 13 },
});
