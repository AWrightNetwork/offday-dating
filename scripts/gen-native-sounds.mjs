// Renders the web's sounds (lib/feedback.ts: Soft wood, and Glass for the match) into WAV files for the native app,
// reading the note table straight from the web file so the two can never differ. Same oscillator, volume and
// envelope: 8 ms rise to the voice's volume, exponential fall to 0.0001 over each note's length.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const src = readFileSync(new URL('../lib/feedback.ts', import.meta.url), 'utf8');
function voice(name) {
  const m = new RegExp(`const ${name}: Voice = \\{ type: '(\\w+)', vol: ([\\d.]+), notes: \\{([\\s\\S]*?)\\} \\};`).exec(src);
  if (!m) throw new Error(`voice ${name} not found in lib/feedback.ts`);
  const notes = {};
  for (const [, ev, list] of m[3].matchAll(/(\w+): (\[\[[^\]]*\](?:, \[[^\]]*\])*\])/g)) notes[ev] = JSON.parse(list);
  return { type: m[1], vol: Number(m[2]), notes };
}
const WOOD = voice('WOOD'), GLASS = voice('GLASS');
const RATE = 44100;
const wave = (type, ph) => type === 'sine' ? Math.sin(2 * Math.PI * ph) : type === 'triangle' ? 1 - 4 * Math.abs(Math.round(ph - 0.25) - (ph - 0.25)) : 0;
export function render(ev) {
  const v = ev === 'match' ? GLASS : WOOD, notes = v.notes[ev];
  if (!notes) throw new Error(`no notes for ${ev}`);
  const len = Math.ceil(RATE * Math.max(...notes.map(([, t, d]) => t + d + 0.02)));
  const out = new Float32Array(len);
  for (const [f, t, d] of notes) {
    const s0 = Math.round(t * RATE), n = Math.round((d + 0.02) * RATE);
    for (let i = 0; i < n && s0 + i < len; i++) {
      const tt = i / RATE;
      const g = tt < 0.008 ? v.vol * (tt / 0.008) : tt <= d ? v.vol * Math.pow(0.0001 / v.vol, (tt - 0.008) / (d - 0.008)) : 0;
      out[s0 + i] += g * wave(v.type, f * tt);
    }
  }
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out[i] * 32767))), 44 + i * 2);
  return buf;
}
export const EVENTS = ['like', 'match', 'msg', 'sent', 'ok', 'err'];
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const dir = new URL('../mobile/assets/sounds/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const ev of EVENTS) writeFileSync(new URL(`${ev}.wav`, dir), render(ev));
  console.log('wrote', EVENTS.map((e) => `${e}.wav`).join(', '));
}
