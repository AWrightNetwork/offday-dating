// Every tappable thing answers within 0.1 s: a 4% press-in (or a slight darkening under reduced motion),
// and a tap area of at least 44 × 44 even when the drawn control is smaller.
import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

// Layout keys that size or place the control in its parent go on the touchable itself, so `flex: 1` or a margin
// on a Press behaves like it would on a View (the segmented control and Crossroads rows depend on this).
const OUTER = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'maxWidth', 'minWidth', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'top', 'left', 'right', 'bottom', 'zIndex'] as const;
function split(style: StyleProp<ViewStyle>) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {}, inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER as readonly string[]).includes(k) ? (outer[k] = v) : (inner[k] = v);
  if (shouldGrowInner(outer, inner)) inner.flexGrow = 1;
  else if (inner.height !== undefined) outer.justifyContent = 'center';   // a fixed shape in a taller space sits centred
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}
import { shouldGrowInner } from '../lib/pressLayout';
import { MIN_TAP, PRESS_SCALE, REDUCED_PRESS_DIM, T_INSTANT } from '../lib/motionTokens';
import { easeMove, useReducedMotion } from '../lib/motion';
import { pressA11yState } from '../lib/a11yState';

type Props = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode; busy?: boolean; shake?: Animated.Value };

export default function Press({ style, children, busy, shake, onPressIn, onPressOut, hitSlop, ...rest }: Props) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => Animated.timing(v, { toValue: x, duration: T_INSTANT, easing: easeMove, useNativeDriver: true }).start();
  const live = !rest.disabled && !busy;
  const transform = reduced ? [] : shake ? [{ scale: v }, { translateX: shake }] : [{ scale: v }];
  const { outer, inner } = split(style);
  return (
    <Pressable {...rest} style={outer} hitSlop={hitSlop ?? 8} accessibilityState={pressA11yState(rest.accessibilityState, rest.disabled, busy)}
      onPressIn={(e) => { if (live) to(reduced ? REDUCED_PRESS_DIM : PRESS_SCALE); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}>
      <Animated.View style={[{ minHeight: MIN_TAP, minWidth: MIN_TAP }, inner, reduced ? { opacity: v } : { transform }]}>{children}</Animated.View>
    </Pressable>
  );
}
