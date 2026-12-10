// Haptics on native (approved: key moments only — match, error, urgent safety alert; on by default, with a switch).
// Native uses the phone's own haptic engine, so iPhones get full haptics (the web could only give one light tick).
// Sound (Soft wood, Glass match, off by default) arrives in step 6.
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const HAPTICS_KEY = 'od-haptics';
export type HapticEvent = 'match' | 'err' | 'alert';
let on = true;
AsyncStorage.getItem(HAPTICS_KEY).then((v) => { on = v !== 'off'; }).catch(() => {});
export const hapticsOn = () => on;
export async function setHaptics(v: boolean) {
  on = v;
  try { if (v) await AsyncStorage.removeItem(HAPTICS_KEY); else await AsyncStorage.setItem(HAPTICS_KEY, 'off'); } catch { /* ignore */ }
}
export function buzz(ev: HapticEvent, force = false) {
  if (!force && !on) return;
  const t = ev === 'match' ? Haptics.NotificationFeedbackType.Success
    : ev === 'err' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Warning;
  Haptics.notificationAsync(t).catch(() => { /* no haptic engine */ });
}
