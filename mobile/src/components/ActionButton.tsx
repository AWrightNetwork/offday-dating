// The native twin of components/ActionButton.tsx on the web. Same state machine and timings (../../../lib/actionState):
// answers the press instantly, shows a spinner inside itself only if the save takes longer than 300 ms, a check
// when `done` is given, a shake plus the error haptic on failure, and ignores extra taps while saving.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { next, isBusy, SLOW_AFTER_MS, DONE_FOR_MS, FAILED_FOR_MS, type Phase, type ActionEvent } from '../../../lib/actionState';
import Press from './Press';
import { buzz, play } from '../lib/feedback';
import { C, SHAKE_MS, SHAKE_PX } from '../lib/motionTokens';
import { easeMove } from '../lib/motion';

type Props = { onAction: () => Promise<boolean | void>; label: string; done?: string; disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'danger' | 'link'; style?: StyleProp<ViewStyle>; accessibilityLabel?: string };

export default function ActionButton({ onAction, label, done, disabled, variant = 'primary', style, accessibilityLabel }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const ph = useRef<Phase>('idle');
  const live = useRef(true);
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const go = (ev: ActionEvent) => { ph.current = next(ph.current, ev, done !== undefined); if (live.current) setPhase(ph.current); };

  async function press() {
    if (isBusy(ph.current)) return;                       // double-tap guard
    go('press');
    const slow = setTimeout(() => go('slow'), SLOW_AFTER_MS);
    let ok = true;
    try { ok = (await onAction()) !== false; } catch { ok = false; }
    clearTimeout(slow);
    go(ok ? 'ok' : 'fail');
    if (ok) play('ok');
    else {
      play('err'); buzz('err');
      const q = SHAKE_MS / 5;
      Animated.sequence([SHAKE_PX, -SHAKE_PX, SHAKE_PX, -SHAKE_PX, 0].map((x) =>
        Animated.timing(shake, { toValue: x, duration: q, easing: easeMove, useNativeDriver: true }))).start();
    }
    setTimeout(() => go('reset'), ok ? DONE_FOR_MS : FAILED_FOR_MS);
  }

  const busy = isBusy(phase);
  const ghost = variant === 'ghost', danger = variant === 'danger', link = variant === 'link';
  // Disabled reads as "not yet", not "loading": neutral grey instead of a faded brand colour (design review 17 Dec).
  const fg = disabled ? '#8a8c99' : link ? C.mute : ghost ? C.blueInk : danger ? C.warn : '#fff';
  const ts = [s.text, link && s.linkT, { color: fg }];
  return (
    <Press onPress={press} disabled={disabled} busy={busy} shake={shake} accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label} style={[s.btn, ghost && s.ghost, danger && s.danger, link && s.link, disabled && !link && s.off, style]}>
      {phase === 'slow' ? <ActivityIndicator color={fg} size={link ? 'small' : undefined} accessibilityLabel="Saving" />
        : phase === 'done' && done !== undefined ? <View style={s.row}><Text style={ts}>✓ </Text><Text style={ts}>{done}</Text></View>
        : <Text style={ts}>{label}</Text>}
    </Press>
  );
}

const s = StyleSheet.create({
  btn: { height: 54, borderRadius: 14, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  ghost: { backgroundColor: C.tint },
  danger: { backgroundColor: C.warnBg },
  off: { backgroundColor: '#e9eaf0' },
  // A quiet text action (the plan's Cancel plan): the web's .plan-cancel, same state machine as every other button.
  link: { height: undefined, minHeight: 32, backgroundColor: 'transparent', paddingHorizontal: 0, alignSelf: 'flex-start', alignItems: 'flex-start' },
  linkT: { fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { fontSize: 17, fontWeight: '600' },
});
