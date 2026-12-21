// Sound and haptics on native (approved 1 Dec 2026). Both optional and stored on this device only (same keys as web).
// Sound: off until the member turns it on. Soft wood for everyday sounds, Glass for the match (Aubrey's pick) —
// the very same notes as the web, rendered from lib/feedback.ts by scripts/gen-native-sounds.mjs. Follows the
// phone's silent switch, mixes with other audio, never twice within a second.
// Haptics: key moments only (match, error, urgent alert). On by default. Native uses the phone's haptic engine,
// so iPhones get full haptics (the web could only give one light tick).
import * as Haptics from 'expo-haptics';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { makeSoundGate } from '../../../lib/soundGate';

export const SOUND_KEY = 'od-sound';
export const HAPTICS_KEY = 'od-haptics';
export type SoundEvent = 'like' | 'match' | 'msg' | 'sent' | 'ok' | 'err';
export type HapticEvent = 'match' | 'err' | 'alert';

const FILES: Record<SoundEvent, number> = {
  like: require('../../assets/sounds/like.wav'), match: require('../../assets/sounds/match.wav'),
  msg: require('../../assets/sounds/msg.wav'), sent: require('../../assets/sounds/sent.wav'),
  ok: require('../../assets/sounds/ok.wav'), err: require('../../assets/sounds/err.wav'),
};

let sound = false, haptics = true;
AsyncStorage.multiGet([SOUND_KEY, HAPTICS_KEY]).then(([[, s], [, h]]) => { sound = s === 'on'; haptics = h !== 'off'; }).catch(() => {});
export const soundOn = () => sound;
export const hapticsOn = () => haptics;
export async function setSound(v: boolean) {
  sound = v;
  try { if (v) await AsyncStorage.setItem(SOUND_KEY, 'on'); else await AsyncStorage.removeItem(SOUND_KEY); } catch { /* ignore */ }
}
export async function setHaptics(v: boolean) {
  haptics = v;
  try { if (v) await AsyncStorage.removeItem(HAPTICS_KEY); else await AsyncStorage.setItem(HAPTICS_KEY, 'off'); } catch { /* ignore */ }
}

let ready = false;
const gate = makeSoundGate();
const players: Partial<Record<SoundEvent, AudioPlayer>> = {};
/** Play a sound if the member turned sounds on (or `force`, for the Try buttons). */
export function play(ev: SoundEvent, force = false) {
  if (!force && !sound) return;
  // Never two sounds within a second, except the match: the Glass chime always plays when Sounds are on (Aubrey, 19 Dec).
  // The same rule as the website (lib/soundGate).
  if (!gate.allow(ev, force)) return;
  try {
    if (!ready) { ready = true; setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {}); }
    const p = players[ev] ?? (players[ev] = createAudioPlayer(FILES[ev]));
    p.seekTo(0); p.play();
  } catch { /* no audio available */ }
}

/** Haptic for a key moment, if the member hasn't turned haptics off. */
export function buzz(ev: HapticEvent, force = false) {
  if (!force && !haptics) return;
  const t = ev === 'match' ? Haptics.NotificationFeedbackType.Success
    : ev === 'err' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Warning;
  Haptics.notificationAsync(t).catch(() => { /* no haptic engine */ });
}
