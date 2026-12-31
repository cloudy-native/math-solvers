// Every sound effect, synthesised. effects(file, events, seconds) writes one 48 kHz mono wav.
import fs from 'node:fs';
import { rng } from './handwriting.mjs';
const SR = 48000, TAU = Math.PI * 2;

export function writeWav(file, buf) {
  const N = buf.length, o = Buffer.alloc(44 + N * 2); o.write('RIFF', 0); o.writeUInt32LE(36 + N * 2, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(1, 22); o.writeUInt32LE(SR, 24); o.writeUInt32LE(SR * 2, 28); o.writeUInt16LE(2, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(N * 2, 40);
  for (let k = 0; k < N; k++) o.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[k])) * 32000), 44 + k * 2);
  fs.writeFileSync(file, o);
}

export function effects(file, events, D) {
  const N = Math.round(D * SR), buf = new Float32Array(N), r = rng(911), noise = () => r() * 2 - 1;
  const play = (t, d, fn) => { const k0 = Math.floor(t * SR), n = Math.floor(d * SR); for (let k = 0; k < n; k++) { const v = fn(k / SR, k / n); if (k0 + k >= 0 && k0 + k < N) buf[k0 + k] += v; } };
  // noise through a filter whose cutoff moves: cut(u) in Hz, band = true for band-pass
  const sweep = (t, d, gain, cut, q, band) => { let lo = 0, bp = 0, soft = 0; play(t, d, (s, u) => { const f = 2 * Math.sin(Math.PI * Math.min(0.16, cut(u) / SR)); lo += f * bp; const hi = noise() - lo - q * bp; bp += f * hi; soft += 0.16 * (bp - soft); return (band ? soft : lo) * gain(u, s); }); };
  // a note: phase is integrated so the pitch can glide
  const tone = (t, d, freq, gain, parts = [1]) => { let ph = 0; play(t, d, (s, u) => { ph += (TAU * freq(s, u)) / SR; let v = 0; parts.forEach((a, i) => { v += a * Math.sin(ph * (i + 1)); }); return v * gain(s, u) * Math.min(1, s / 0.003) * Math.min(1, (d - s) / 0.01); }); };
  const bell = (t, f, g, d = 1.1) => { tone(t, d, () => f, (s) => g * Math.exp(-s * 5)); tone(t, d * 0.6, () => f * 2.76, (s) => g * 0.3 * Math.exp(-s * 11)); tone(t, d * 0.4, () => f * 5.4, (s) => g * 0.12 * Math.exp(-s * 20)); };
  const play1 = {
    whoosh: ({ t, d }) => sweep(t, d, (u) => 0.5 * Math.sin(Math.PI * u) ** 2, (u) => 350 + 1500 * Math.sin(Math.PI * u) ** 1.5, 0.7, true),
    puff: ({ t }) => { sweep(t, 0.9, (u, s) => 0.75 * Math.min(1, s / 0.012) * Math.exp(-s * 5.5), (u) => 2600 * Math.exp(-4.5 * u) + 160, 1.1, false); tone(t, 0.25, (s) => 60 + 90 * Math.exp(-s * 25), (s) => 0.4 * Math.exp(-s * 16)); },
    thud: ({ t }) => { tone(t, 0.3, (s) => 52 + 120 * Math.exp(-s * 38), (s) => 0.6 * Math.exp(-s * 15), [1, 0.25]); sweep(t, 0.05, (u) => 0.35 * (1 - u), () => 1500, 1, false); },
    dots: ({ t, d, n }) => { const scale = [0, 2, 4, 7, 9]; for (let i = 0; i < n; i++) { const step = Math.floor((i / n) * 14), f = 523.25 * 2 ** ((scale[step % 5] + 12 * Math.floor(step / 5)) / 12); tone(t + (i / n) * (d - 0.2), 0.09, () => f, (s) => (n > 20 ? 0.09 : 0.15) * Math.exp(-s * 45), [1, 0.3]); } },
    shimmer: ({ t }) => [1046.5, 1318.5, 1568, 2093].forEach((f, i) => bell(t + i * 0.07, f, 0.085, 0.8)),
    bloop: ({ t }) => tone(t, 0.16, (s) => 330 + 2900 * s, (s, u) => 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.05)), [1, 0.2]),
    ding: ({ t }) => { bell(t, 1318.5, 0.11); bell(t + 0.09, 1975.5, 0.11, 1.3); },
    buzz: ({ t }) => [0, 0.2].forEach((o, i) => tone(t + o, i ? 0.32 : 0.14, () => (i ? 116.5 : 138.6), (s, u) => 0.1 * (1 - u * 0.5), [1, 0.6, 0.45, 0.3, 0.2, 0.12])),
    tada: ({ t }) => { sweep(t, 0.12, (u) => 0.5 * (1 - u) ** 2, (u) => 3000 - 2000 * u, 1, false); [523.25, 659.25, 784, 1046.5].forEach((f, i) => bell(t + 0.04 + i * 0.075, f, 0.095, 1.6)); [784, 1046.5, 1318.5].forEach((f) => bell(t + 0.36, f, 0.062, 1.8)); },
  };
  for (const e of events) play1[e.k](e);
  for (let k = 0; k < N; k++) buf[k] = Math.tanh(buf[k] * 2) * 0.8; // soft limiter
  writeWav(file, buf);
}
