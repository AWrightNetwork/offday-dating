// Reduced motion on native: the phone's Reduce Motion setting, or Off Day's own switch (stored on this device only,
// same key as the web). Either one turns slides, scales, tilts and shakes into short fades.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EASE_ENTER, EASE_EXIT, EASE_MOVE } from './motionTokens';

export const MOTION_KEY = 'od-motion';
export const easeEnter = Easing.bezier(...EASE_ENTER);
export const easeMove = Easing.bezier(...EASE_MOVE);
export const easeExit = Easing.bezier(...EASE_EXIT);

let appReduced = false, phoneReduced = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
AsyncStorage.getItem(MOTION_KEY).then((v) => { appReduced = v === 'reduced'; emit(); }).catch(() => {});
AccessibilityInfo.isReduceMotionEnabled().then((v) => { phoneReduced = v; emit(); }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { phoneReduced = v; emit(); });

export const reducedMotion = () => appReduced || phoneReduced;
export const phoneReducesMotion = () => phoneReduced;
export async function setAppReducedMotion(on: boolean) {
  appReduced = on; emit();
  try { if (on) await AsyncStorage.setItem(MOTION_KEY, 'reduced'); else await AsyncStorage.removeItem(MOTION_KEY); } catch { /* storage unavailable */ }
}
export function useReducedMotion() {
  const [v, setV] = useState(reducedMotion());
  useEffect(() => { const f = () => setV(reducedMotion()); subs.add(f); f(); return () => { subs.delete(f); }; }, []);
  return v;
}
