// Sound and haptics. Both optional and stored on this device only (Me → Notifications).
// Sound: off until the member turns it on. Soft wood for everyday sounds, Glass for the match (Aubrey's pick).
// Sounds are made in the browser (no files) and follow the phone's silent switch on iPhone.
// Haptics: key moments only (match, error, urgent alert). On by default; phones without vibration ignore it.
import { makeSoundGate } from './soundGate';

export const SOUND_KEY = 'od-sound';
export const HAPTICS_KEY = 'od-haptics';
export type SoundEvent = 'like' | 'match' | 'msg' | 'sent' | 'ok' | 'err';
export type HapticEvent = 'match' | 'err' | 'alert';

type Note = [freq: number, start: number, dur: number];
type Voice = { type: OscillatorType; vol: number; notes: Partial<Record<SoundEvent, Note[]>> };
const WOOD: Voice = { type: 'sine', vol: 0.16, notes: {
  like: [[660, 0, 0.12]], msg: [[880, 0, 0.1], [1175, 0.07, 0.14]], sent: [[1047, 0, 0.06]],
  ok: [[784, 0, 0.1], [1047, 0.07, 0.16]], err: [[220, 0, 0.18], [196, 0.12, 0.22]] } };
const GLASS: Voice = { type: 'triangle', vol: 0.1, notes: { match: [[1047, 0, 0.5], [1568, 0.1, 0.6], [2093, 0.2, 0.8]] } };
const PATTERN: Record<HapticEvent, number[]> = { match: [20, 80, 30, 80, 40], err: [30, 40, 30, 40, 30], alert: [60, 60, 60] };

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };
export const soundOn = () => typeof window !== 'undefined' && read(SOUND_KEY) === 'on';
export const hapticsOn = () => typeof window !== 'undefined' && read(HAPTICS_KEY) !== 'off';
export const setSound = (on: boolean) => write(SOUND_KEY, on ? 'on' : null);
export const setHaptics = (on: boolean) => write(HAPTICS_KEY, on ? null : 'off');

let ac: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!ac) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null; ac = new C();
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}

const gate = makeSoundGate();
/** Play a sound if the member turned sounds on (or `force`, for the Try button). Never two within a second, except
 *  the match chime (lib/soundGate, the same rule as the app). */
export function play(ev: SoundEvent, force = false) {
  if (typeof window === 'undefined' || (!force && !soundOn())) return;
  if (!gate.allow(ev, force)) return;
  const voice = ev === 'match' ? GLASS : WOOD;
  const a = audio(); if (!a) return;
  for (const [f, t, d] of voice.notes[ev] ?? []) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = voice.type; o.frequency.value = f;
    const s = a.currentTime + t;
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(voice.vol, s + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
    o.connect(g).connect(a.destination); o.start(s); o.stop(s + d + 0.02);
  }
}

// iPhone browsers have no vibration API; tapping a hidden iOS switch gives one light tick (iOS 18+).
let tick: HTMLLabelElement | null = null;
function iosTick() {
  if (!tick) {
    const input = document.createElement('input');
    input.type = 'checkbox'; input.setAttribute('switch', ''); input.id = 'od-tick'; input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true'); input.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-9px';
    tick = document.createElement('label'); tick.htmlFor = 'od-tick'; tick.setAttribute('aria-hidden', 'true'); tick.style.display = 'none';
    document.body.append(input, tick);
  }
  tick.click();
}
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Haptic for a key moment, if the member hasn't turned haptics off. */
export function buzz(ev: HapticEvent, force = false) {
  if (typeof window === 'undefined' || (!force && !hapticsOn())) return;
  const p = PATTERN[ev];
  if (typeof navigator.vibrate === 'function') { try { navigator.vibrate(p); } catch { /* not allowed */ } return; }
  if (isIOS()) { let t = 0; for (let i = 0; i < p.length; i += 2) { setTimeout(iosTick, t); t += (p[i] ?? 0) + (p[i + 1] ?? 0); } }
}

/** What this device can do, for the settings note. */
export function deviceSupport(): 'vibrate' | 'ios' | 'none' {
  if (typeof window === 'undefined') return 'none';
  return typeof navigator.vibrate === 'function' ? 'vibrate' : isIOS() ? 'ios' : 'none';
}
