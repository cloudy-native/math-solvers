// Integrated loudness in LUFS (how loud it sounds, not how high it peaks). null if it can't be measured.
import { spawnSync } from 'node:child_process';
export function loudness(file) {
  // Plain ebur128, because older ffmpegs lack its quieter logging options. Only the final summary counts.
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const m = (r.stderr || '').split('Summary:').at(-1).match(/^\s*I:\s+(-[\d.]+) LUFS/m);
  if (!m) console.warn(`  couldn't measure the loudness of ${file}; is ffmpeg installed?`);
  return m ? +m[1] : null;
}
