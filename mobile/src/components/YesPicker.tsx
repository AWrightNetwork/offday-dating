// "Say yes to" picker (development, 1 Jan 2027): grouped taps, up to five, no typing. Used in setup and the profile editor.
import { StyleSheet, Text, View } from 'react-native';
import Press from './Press';
import { C } from '../lib/motionTokens';
import { YES_MAX, YES_TO } from '../../../lib/yesTo';

const GROUPS = [...new Set(YES_TO.map((x) => x.group))];
export default function YesPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const full = value.length >= YES_MAX;
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : full ? value : [...value, k]);
  return (
    <View style={{ gap: 16 }}>
      <Text style={p.count} accessibilityLiveRegion="polite">{value.length === 0 ? `Pick up to ${YES_MAX}` : `${value.length} of ${YES_MAX} picked`}</Text>
      {GROUPS.map((g) => (
        <View key={g} style={{ gap: 8 }}>
          <Text style={p.k}>{g.toUpperCase()}</Text>
          <View style={p.wrap}>
            {YES_TO.filter((x) => x.group === g).map((x) => {
              const on = value.includes(x.key); const off = !on && full;
              return (
                <Press key={x.key} onPress={() => toggle(x.key)} disabled={off} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: off }}
                  accessibilityLabel={x.label} testID={`yes-${x.key}`} style={[p.chip, on && p.on, off && p.dim]}>
                  <Text style={[p.t, on && p.tOn]}>{x.label}</Text>
                </Press>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}
const p = StyleSheet.create({
  count: { fontSize: 14, fontWeight: '700', color: C.mute },
  k: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: C.mute },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, borderRadius: 999, borderWidth: 1.5, borderColor: '#dcdfe9', backgroundColor: '#fff', paddingHorizontal: 14, justifyContent: 'center' },
  on: { backgroundColor: C.blue, borderColor: C.blue },
  dim: { opacity: 0.45 },
  t: { fontSize: 15, fontWeight: '600', color: C.ink },
  tOn: { color: '#fff' },
});
