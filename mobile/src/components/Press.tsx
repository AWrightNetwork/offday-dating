// Every tappable thing answers within 0.1 s: a 4% press-in (or a slight darkening under reduced motion),
// and a tap area of at least 44 × 44 even when the drawn control is smaller.
import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { MIN_TAP, PRESS_SCALE, REDUCED_PRESS_DIM, T_INSTANT } from '../lib/motionTokens';
import { easeMove, useReducedMotion } from '../lib/motion';

type Props = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode; busy?: boolean; shake?: Animated.Value };

export default function Press({ style, children, busy, shake, onPressIn, onPressOut, hitSlop, ...rest }: Props) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(1)).current;
  const to = (x: number) => Animated.timing(v, { toValue: x, duration: T_INSTANT, easing: easeMove, useNativeDriver: true }).start();
  const live = !rest.disabled && !busy;
  const transform = reduced ? [] : shake ? [{ scale: v }, { translateX: shake }] : [{ scale: v }];
  return (
    <Pressable {...rest} hitSlop={hitSlop ?? 8} accessibilityState={{ disabled: !!rest.disabled, busy: !!busy }}
      onPressIn={(e) => { if (live) to(reduced ? REDUCED_PRESS_DIM : PRESS_SCALE); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}>
      <Animated.View style={[{ minHeight: MIN_TAP, minWidth: MIN_TAP }, style, reduced ? { opacity: v } : { transform }]}>{children}</Animated.View>
    </Pressable>
  );
}
