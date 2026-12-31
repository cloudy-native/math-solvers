// bun run render 03-roots        renders/03-roots.mp4 (no names = every short)
// Then masters the sound: lifts the whole mix to YouTube's -14 LUFS, keeping its balance, with peaks held under -1.5 dB.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { loudness } from './loudness.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2);
const flags = args.filter((a, i) => a.startsWith('--') || args[i - 1]?.startsWith('--')), names = args.filter((a) => !flags.includes(a));
const run = (cmd, a, cwd) => { const r = spawnSync(cmd, a, { cwd, stdio: 'inherit' }); if (r.status) { console.error(`${cmd} failed`); process.exit(1); } };
fs.mkdirSync(path.join(ROOT, 'renders'), { recursive: true });
for (const d of names.length ? names : fs.readdirSync(path.join(ROOT, 'shorts')).filter((n) => fs.existsSync(path.join(ROOT, 'shorts', n, 'index.html'))).sort()) {
  const out = path.join(ROOT, 'renders', `${d}.mp4`), raw = path.join(ROOT, 'renders', `${d}.raw.mp4`);
  run('bunx', ['hyperframes', 'render', '-o', raw, ...flags], path.join(ROOT, 'shorts', d));
  const is = loudness(raw), gain = is === null ? 0 : Math.max(-12, Math.min(12, -14 - is));
  run('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-c:v', 'copy', '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=3:release=80:level=disabled`, '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out]);
  fs.rmSync(raw);
  console.log(`\n${path.relative(ROOT, out)}: sound was ${is} LUFS, now ${loudness(out)} LUFS`);
}
