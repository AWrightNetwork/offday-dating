// A date field: the phone's own date picker on iOS and Android; a typed YYYY-MM-DD box in the browser preview.
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import Press from './Press';
import { fmtDate } from '../../../lib/format';
import { C } from '../lib/motionTokens';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = (x: string) => new Date(Number(x.slice(0, 4)), Number(x.slice(5, 7)) - 1, Number(x.slice(8)));

export default function DateField({ value, onChange, min, max }: { value: string; onChange: (d: string) => void; min: string; max?: string }) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') return <TextInput style={s.input} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" accessibilityLabel="Date" />;
  const [y, m, d] = (value || max || min).split('-').map(Number);
  return (
    <View>
      <Press onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel={value ? `Date, ${fmtDate(value)}` : 'Choose a date'} style={[s.input, { justifyContent: 'center' }]}>
        <Text style={{ fontSize: 16, color: value ? C.ink : '#9a9db0' }}>{value ? fmtDate(value) : 'Choose a date'}</Text></Press>
      {open && <DateTimePicker value={new Date(y, m - 1, d)} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'}
        minimumDate={toDate(min)}
        maximumDate={max ? toDate(max) : undefined}
        onChange={(e, date) => { if (Platform.OS !== 'ios') setOpen(false); if (e.type === 'set' && date) { onChange(iso(date)); if (Platform.OS === 'ios') setOpen(false); } }} />}
    </View>);
}

const s = StyleSheet.create({
  input: { height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: C.ink },
});
