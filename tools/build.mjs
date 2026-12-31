// puzzle.json -> data.js (timed strokes and effects), scratch.wav (pen), effects.wav, index.html
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process';
import { write, text, loop, rng } from './handwriting.mjs';
import { effects } from './sound.mjs';
import { loudness } from './loudness.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEFT = -4.0, MAXW = 7.9, CAP = 0.98, ROWGAP = 0.62;

const gridSize = (dots) => { const [c, r] = [dots].flat().length === 2 ? dots : [dots, dots], p = Math.min(c * r < 3 ? 0.62 : 0.42, 1.42 / r, 2.2 / c); return { c, r, p, w: (c - 0.28) * p }; };
function plan(p) {
  let y = 0, bubble = null; const rows = [];
  p.steps.forEach((s, i) => {
    let note = null;
    if (s.aside && !p.steps[i - 1]?.aside) { // side notes sit in a thought bubble; several in a row share one
      const top = y - 1.15, words = text(s.note || 'Quick reminder', p.seed * 100 + i + 50), k = Math.min(0.5, (MAXW - 0.6) / words.w), base = top - 0.42 - 0.5;
      note = words.strokes.map((q) => ({ k, c: q.c, pts: q.pts.map(([a, c]) => [LEFT + 0.25 + a * k, base + c * k]) }));
      bubble = { x0: LEFT - 0.45, x1: LEFT + 0.25 + words.w * k + 0.5, y1: top }; y = base + 0.1;
    }
    const b = write(s.math, p.seed * 100 + i), inset = s.aside ? 0.25 : 0, room = (s.dots ? Math.min(MAXW, 4.45 - gridSize(s.dots).w - 0.4 - LEFT) : MAXW) - inset * 2, k = Math.min(CAP * (s.size || 1), room / b.w); // leave space for dots
    const pad = s.box ? 0.45 : 0;
    y -= b.up * k + (i ? ROWGAP : 0) + pad;
    const x0 = LEFT + inset + (s.box ? 0.55 : 0);
    const strokes = b.strokes.map((q) => ({ k: q.k * k, late: q.late, tags: q.tags, struck: q.struck, c: q.c, g: q.g, pts: q.pts.map(([a, c]) => [x0 + a * k, y + c * k]) }));
    strokes.sort((a, b) => !!a.late - !!b.late); const cut = strokes.find((q) => q.late); if (cut) cut.pause = 0.5;
    if (s.box) strokes.push({ k: 1, pause: 0.45, pts: loop(x0 - 0.5, y - b.down * k - 0.42, x0 + b.w * k + 0.42, y + Math.max(1, b.up) * k + 0.38, p.seed + 5) });
    rows.push({ strokes, right: x0 + b.w * k, mid: y + (b.up - b.down) * k / 2, top: y + b.up * k + pad, bottom: y - b.down * k - pad });
    y -= b.down * k + pad;
    const row = rows.at(-1); row.note = note;
    if (s.aside) {
      if (note) row.bubble = bubble;
      let low = y; bubble.x1 = Math.max(bubble.x1, row.right + 0.5);
      if (s.dots) { const g = gridSize(s.dots); bubble.x1 = Math.max(bubble.x1, Math.max(3.0, row.right + 0.4 + g.w / 2) + g.w / 2 + 0.4); low = Math.min(low, row.mid - g.r * g.p / 2); }
      if (!p.steps[i + 1]?.aside) { bubble.y0 = low - 0.42; y = bubble.y0 - 0.2; }
    }
  });
  return rows;
}

// Pen speed: slow into bends and at both ends, quick on straights. t in relative seconds.
function timeStroke(pts) {
  const n = pts.length, t = [0], v = [];
  let L = 0; const s = [0];
  for (let i = 1; i < n; i++) s.push(L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 3)], b = pts[i], c = pts[Math.min(n - 1, i + 3)];
    const u = [b[0] - a[0], b[1] - a[1]], w = [c[0] - b[0], c[1] - b[1]];
    const turn = Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1])) || 0;
    const end = Math.min(1, 0.3 + Math.min(s[i], L - s[i]) / 0.22);
    v.push((9 / (1 + 2.6 * turn)) * end * (0.6 + 0.4 * Math.min(1.8, L)));
  }
  for (let k = 0; k < 3; k++) for (let i = 1; i < n - 1; i++) v[i] = (v[i - 1] + 2 * v[i] + v[i + 1]) / 4;
  for (let i = 1; i < n; i++) t.push(t[i - 1] + (s[i] - s[i - 1]) / ((v[i] + v[i - 1]) / 2));
  return { t, v };
}

// The first step, drawn once more for the fixed panel at the top
function equation(p) {
  const b = write(p.steps[0].math, p.seed * 100), W = 900, H = 160, pts = b.strokes.flatMap((s) => s.pts);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const m = 6, k = Math.min(108, (W - 2 * m) / (x1 - x0), (H - 2 * m) / (y1 - y0)), top = (H - (y1 - y0) * k) / 2;
  const d = b.strokes.map((s) => 'M' + s.pts.map(([x, y]) => `${(m + (x - x0) * k).toFixed(1)} ${(top + (y1 - y) * k).toFixed(1)}`).join('L')).join('');
  return `<svg class="eq" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path stroke-width="${(k * 0.085).toFixed(1)}" d="${d}"/></svg>`;
}

// Overwrites in place (fs.cpSync deletes first, which some mounted folders refuse)
function copy(from, to) {
  if (!fs.statSync(from).isDirectory()) return fs.writeFileSync(to, fs.readFileSync(from));
  fs.mkdirSync(to, { recursive: true });
  for (const n of fs.readdirSync(from)) if (n !== '.DS_Store') copy(path.join(from, n), path.join(to, n));
}

// ---- transformations: symbols that carry over glide from the row they came from ----
const PTS = 48, DROP = 0.75, CLASH = 1.15, SETTLE = 1.05, GLIDE = 1.2, THINK = 1.5;
const nib = (s, m) => (0.082 - 0.0036 * Math.min(8, s.v[m])) * (0.72 + 0.28 * Math.min(1, s.k)) * Math.min(1, 0.72 + 0.09 * Math.min(m, s.pts.length - 1 - m));
function even(s) { // stroke -> PTS evenly spaced [x, y, width]
  const L = [0]; for (let i = 1; i < s.pts.length; i++) L.push(L[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]));
  const out = []; let j = 0;
  for (let i = 0; i < PTS; i++) {
    const d = (i / (PTS - 1)) * L.at(-1); while (j < L.length - 2 && L[j + 1] < d) j++;
    const u = L[j + 1] > L[j] ? Math.min(1, (d - L[j]) / (L[j + 1] - L[j])) : 0, a = s.pts[j], b = s.pts[j + 1];
    out.push(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, nib(s, j) + (nib(s, j + 1) - nib(s, j)) * u);
  }
  return out.map((v) => +v.toFixed(3));
}
const centre = (list) => { const p = list.flatMap((s) => s.pts), x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; };
const inkOf = (s) => (s.trap ? 2 : s.aside ? 1 : 0);
// Dots to the right of a row, to show a number as a shape. 4 = a 4 x 4 square, [7, 2] = 2 rows of 7.
// "lit": 3 colours three of them in once they are down; "half": true cuts them in half
function grid(step, row, t, ink) {
  const { c, r, p, w } = gridSize(step.dots), g = { c, r, p: +p.toFixed(3), x: +Math.max(3.0, row.right + 0.4 + w / 2).toFixed(3), y: +row.mid.toFixed(3), t, d: +(0.35 + c * r * 0.017).toFixed(3), ink };
  if (step.half) g.half = 1;
  if (step.lit) { g.lit = Array.from({ length: c * r }, (_, i) => i).sort((a, b) => (step.lit % c ? (a % c) - (b % c) || a - b : a - b)).slice(0, step.lit); g.d = +(g.d + 0.35).toFixed(3); }
  return g;
}
const plinks = (g, t) => [{ k: 'dots', t, d: g.lit ? g.d - 0.35 : g.d, n: g.c * g.r }, ...(g.lit ? [{ k: 'shimmer', t: t + g.d - 0.35 }] : [])];
function morph(rows, i, p) {
  const row = rows[i], step = p.steps[i];
  const has = (key) => (s) => s.tags?.some((t) => t.out === key);
  const above = (key) => { for (let j = i - 1; j >= 0; j--) if (rows[j].strokes.some(has(key))) return j; return -1; };
  const sources = (key) => { const j = above(key), m = new Map(); if (j >= 0) for (const s of rows[j].strokes) { const t = s.tags?.find((q) => q.out === key); if (t) m.set(t.inst, [...(m.get(t.inst) || []), s]); } return [...m.values()].map((strokes) => ({ j, strokes })); };
  const targets = new Map();
  for (const s of row.strokes) for (const t of s.tags || []) if (t.in.some((k) => above(k) >= 0)) { if (!targets.has(t.inst)) targets.set(t.inst, { keys: t.in.join(''), strokes: [] }); targets.get(t.inst).strokes.push(s); s.auto = true; break; }
  // "stamp": symbols that slam down onto the page, one group after another
  const stamps = (step.stamp || []).map((keys) => { const m = new Map(); for (const s of row.strokes) { const t = !s.auto && s.tags?.find((q) => keys.includes(q.out)); if (t) { s.auto = true; m.set(t.inst, [...(m.get(t.inst) || []), s]); } } return [...m.values()]; });
  if (!targets.size) return null;
  const all = [...targets.values()].map((t) => ({ ...t, from: [...t.keys].flatMap(sources) }));
  // "result": waits for the rest of the row, then grows out of the symbol it came from in this same row
  const results = all.filter((t) => t.strokes[0].tags.some((q) => (step.result || '').includes(q.out))), list = all.filter((t) => !results.includes(t));
  for (const t of list) { const twins = list.filter((u) => u.keys === t.keys); if (twins.length > 1 && twins.length === t.from.length) t.pick = t.from[twins.indexOf(t)]; }
  for (const t of list) if (t.pick) t.from = [t.pick];
  const eq = (r) => { const g = new Set(r.strokes.filter((s) => s.c === '=').map((s) => s.g)); return g.size === 1 ? r.strokes.filter((s) => s.c === '=') : null; };
  const mine = eq(row); // a lone = follows along by itself
  if (mine && !mine[0].auto && row.strokes[0] !== mine[0]) for (let j = i - 1; j >= 0; j--) if (!inkOf(p.steps[j]) && eq(rows[j])) { mine.forEach((s) => { s.auto = true; }); list.push({ from: [{ j, strokes: eq(rows[j]) }], strokes: mine }); break; }
  const pairs = step.cancel || [], dropRow = pairs.length ? above(pairs[0][0][0]) : -1;
  const clash = pairs.length > 0, start = clash ? DROP + CLASH : 0, span = (clash ? SETTLE : GLIDE) - 0.22, fx = [], sfx = [{ k: 'whoosh', t: 0, d: clash ? DROP : GLIDE }];
  const xs = list.map((t) => centre(t.strokes)[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), items = [];
  list.forEach((t, q) => t.from.forEach((s) => { for (let n = 0; n < Math.max(s.strokes.length, t.strokes.length); n++) items.push({ a: even(s.strokes[n % s.strokes.length]), b: even(t.strokes[n % t.strokes.length]), s: +(start + (x1 > x0 ? (xs[q] - x0) / (x1 - x0) : 0) * 0.22).toFixed(3), d: +span.toFixed(3), drop: s.j === dropRow ? 1 : 0, ink: [inkOf(p.steps[s.j]), inkOf(step)] }); }));
  const dy = dropRow >= 0 ? +(row.mid - rows[dropRow].mid).toFixed(3) : 0;
  const cancel = pairs.map((pair) => {
    const sides = pair.map((keys) => rows[dropRow].strokes.filter((s) => [...keys].some((k) => has(k)(s))));
    if (sides.some((s) => !s.length)) throw new Error(`cancel ${JSON.stringify(pair)}: nothing with that tag above step ${i + 1}`);
    const c = sides.map(centre);
    return { at: [+((c[0][0] + c[1][0]) / 2).toFixed(3), +((c[0][1] + c[1][1]) / 2).toFixed(3)], strokes: sides.flat().map(even) };
  });
  cancel.forEach((c) => { fx.push({ k: 'smoke', t: start - 0.03, x: c.at[0], y: c.at[1] + dy, s: 1 }); sfx.push({ k: 'puff', t: start - 0.03 }); });
  let len = clash ? DROP + CLASH + SETTLE : list.length ? GLIDE : 0.1;
  list.forEach((t) => { if (t.from.length > 1) { const [x, y] = centre(t.strokes); fx.push({ k: 'spark', t: len - 0.12, x, y, s: 1 }); sfx.push({ k: 'bloop', t: len - 0.2 }); } });
  const shut = (s) => ({ ink: [3, inkOf(step)], drop: 0, ...s });
  for (const groups of stamps) {
    for (const g of groups) { const [cx, cy] = centre(g); for (const s of g) { const b = even(s), a = b.map((v, i) => +(i % 3 === 0 ? cx + (v - cx) * 3.2 : i % 3 === 1 ? cy + (v - cy) * 3.2 + 0.7 : v * 2.4).toFixed(3)); items.push(shut({ a, b, s: +len.toFixed(3), d: 0.34, k: 'stamp' })); } fx.push({ k: 'dust', t: len + 0.32, x: cx, y: cy, s: 1 }); }
    fx.push({ k: 'bump', t: len + 0.32, s: 1 }); sfx.push({ k: 'thud', t: len + 0.32 }); len += 0.62;
  }
  let dots = null;
  if (step.dots) { len += 0.1; dots = grid(step, row, len, inkOf(step)); sfx.push(...plinks(dots, len)); len += dots.d + 0.25; }
  let side = null;
  if (step.side !== undefined) { side = { row: step.side, t: len }; sfx.push({ k: 'shimmer', t: len }); len += 0.75; }
  for (const t of results) {
    const own = row.strokes.filter((s) => s.tags?.some((q) => t.keys.includes(q.out)) && !t.strokes.includes(s)), from = own.length ? own : t.from[0].strokes;
    for (let n = 0; n < Math.max(from.length, t.strokes.length); n++) items.push({ a: even(from[n % from.length]), b: even(t.strokes[n % t.strokes.length]), s: +len.toFixed(3), d: 0.85, drop: 0, ink: [inkOf(step), inkOf(step)] });
    const [x, y] = centre(t.strokes); fx.push({ k: 'spark', t: len + 0.75, x, y, s: 1 }); sfx.push({ k: 'whoosh', t: len, d: 0.7 }, { k: 'bloop', t: len + 0.68 });
  }
  if (results.length) len += 0.95;
  return { len: +len.toFixed(3), dy, items, cancel, fx, sfx, dots, side };
}

// "music": { "file": "Track.mp3" } in puzzle.json picks a track from audio/. Its loudness is measured, then set
// to sit just under the effects, whatever level it was exported at. It dips under every effect and fades in and out.
const BED = -22; // LUFS
const LEVEL = { whoosh: 0.6, bloop: 0.6, dots: 0.6, shimmer: 0.6, thud: 0.45, puff: 0.4, ding: 0.55, buzz: 0.5, tada: 0.45 }, LASTS = { puff: 0.7, thud: 0.3, ding: 0.8, buzz: 0.6, tada: 1.5, bloop: 0.25, shimmer: 0.7 };
// A track shorter than the video is crossfaded into itself
function longEnough(src, dir, name, D) {
  let len = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], { encoding: 'utf8' }).stdout;
  const quiet = [...(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', src, '-af', 'silencedetect=n=-45dB:d=0.4', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '').matchAll(/silence_(start|end): ([\d.]+)/g)], ends = quiet.at(-1);
  if (ends && (ends[1] === 'start' || +ends[2] > len - 0.3)) len = +quiet.filter((q) => q[1] === 'start').at(-1)[2]; // silence at the end doesn't count
  if (!len || len >= D) return name;
  const trim = 'areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse', out = 'music-loop.m4a', n = Math.ceil(D / Math.max(10, len - 8)) + 1;
  let graph = Array.from({ length: n }, (_, i) => `[${i}:a]${trim}[t${i}]`).join(';'), last = 't0';
  for (let i = 1; i < n; i++) { graph += `;[${last}][t${i}]acrossfade=d=4[x${i}]`; last = `x${i}`; }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...Array(n).fill(['-i', src]).flat(), '-filter_complex', graph, '-map', `[${last}]`, '-t', String(D), '-c:a', 'aac', '-b:a', '192k', path.join(dir, out)], { encoding: 'utf8' });
  if (r.status) { console.warn(`  couldn't loop the music: ${r.stderr}`); return name; }
  fs.rmSync(path.join(dir, name), { force: true }); console.log(`  music: ${Math.round(len)}s track looped to ${D}s`);
  return out;
}
function music(dir, p, sfx, D) {
  if (!p.music?.file) return '';
  const src = path.join(ROOT, 'audio', p.music.file); let name = `music${path.extname(src).toLowerCase()}`;
  if (!fs.existsSync(src)) throw new Error(`No "${p.music.file}" in audio/`);
  for (const old of fs.readdirSync(dir)) if (/^music(-loop)?\.\w+$/.test(old) && old !== name) fs.rmSync(path.join(dir, old)); // from an earlier choice
  copy(src, path.join(dir, name));
  name = longEnough(src, dir, name, D + (p.music.start || 0));
  const is = loudness(src), want = p.music.level ?? BED, auto = is === null ? 0.3 : 10 ** ((want - is) / 20);
  if (is !== null) console.log(`  music: ${is} LUFS, playing at ${Math.round((p.music.volume ?? auto) * 100)}% to sit at ${p.music.volume ? 'your own level' : `${want} LUFS`}`);
  const { volume = +Math.min(1, auto).toFixed(3), duck = 1, start = 0 } = p.music, step = 0.1, need = Array.from({ length: Math.ceil(D / step) + 1 }, () => 1);
  for (const e of sfx) for (let i = Math.max(0, Math.floor((e.t - 0.12) / step)); i <= (e.t + (LASTS[e.k] ?? e.d ?? 0.4)) / step && i < need.length; i++) need[i] = Math.min(need[i], 1 - (1 - LEVEL[e.k]) * duck);
  const g = []; let v = 1; for (const n of need) { v = n < v ? n : Math.min(n, v + 0.05); g.push(v); } // dips fast, comes back over about a second
  const points = g.map((q, i) => ({ t: +(i * step).toFixed(2), v: +q.toFixed(3) })).filter((q, i, a) => !i || i === a.length - 1 || q.v !== a[i - 1].v || q.v !== a[i + 1].v);
  if (points.length > 512) points.length = 512;
  return `\n    <audio id="music" data-start="0" data-duration="${D}" data-media-start="${start}" data-track-index="3" data-volume="${volume}" data-fade-in="0.6" data-fade-out="2" data-automation='${JSON.stringify({ version: 1, lanes: [{ target: 'volume', points }] })}' src="${name}"></audio>`;
}

function build(dir) {
  const p = JSON.parse(fs.readFileSync(path.join(dir, 'puzzle.json')));
  const rows = plan(p), START = 0.7;
  rows.forEach((r) => [...r.strokes, ...(r.note || [])].forEach((s) => Object.assign(s, timeStroke(s.pts))));
  rows.forEach((r, i) => { r.morph = morph(rows, i, p); r.pen = r.strokes.filter((s) => !s.auto); });
  // Things that happen after the pen has finished a row
  rows.forEach((r, i) => {
    r.tail = 0; r.after = [];
    const struck = new Map(); for (const s of r.strokes) if (s.struck) struck.set(s.struck, [...(struck.get(s.struck) || []), s]);
    if (struck.size) { let q = 0; for (const g of struck.values()) r.after.push({ k: 'strike', t: 0.15 + 0.1 * q++, g }); r.tail += 0.6; }
    if (!r.morph && p.steps[i].dots) { r.dots = grid(p.steps[i], r, 0.3, inkOf(p.steps[i])); r.tail += r.dots.d + 0.45; }
  });
  // Pauses are real seconds; writing is scaled so the whole thing lands on p.duration.
  let ink = 0, fixed = START + p.hold, prev = null;
  const lift = (a, b) => 0.09 + 0.045 * Math.min(8, Math.hypot(a[0] - b[0], a[1] - b[1]));
  rows.forEach((r, i) => { fixed += r.tail + (r.note ? THINK : 0); if (r.morph) fixed += r.morph.len + (r.pen.length ? 0.45 : 0); r.pen.forEach((s, j) => { ink += s.t.at(-1); if (prev && j) ink += lift(prev, s.pts[0]); if (s.pause) fixed += s.pause; prev = s.pts.at(-1); }); if (i < rows.length - 1) fixed += p.steps[i].pause ?? 1.2; });
  p.duration ??= Math.ceil(fixed + ink / 1.18); // no duration given: write at a comfortable pace
  const K = (p.duration - fixed) / ink;
  if (K < 0.6) console.warn(`  handwriting is ${(1 / K).toFixed(1)}x natural speed; raise "duration"`);
  let T = START; prev = null; const out = [], steps = [], morphs = [], FX = [], SFX = [], DOTS = [], DIM = [], BUBBLES = []; const f = (v, d = 3) => +v.toFixed(d);
  rows.forEach((r, i) => {
    steps.push({ t: f(T), mid: f(r.mid), top: f(r.top), bottom: f(r.bottom) });
    if (r.note) { // the bubble pops up, its note writes itself, then the pen carries on inside
      const b = r.bubble, L = r.note.reduce((a, s) => a + s.t.at(-1), 0), write = 0.7; let t0 = T + 0.45;
      BUBBLES.push({ t: f(T), x0: f(b.x0), x1: f(b.x1), y0: f(b.y0), y1: f(b.y1) }); SFX.push({ k: 'bloop', t: T }, { k: 'bloop', t: T + 0.14 });
      for (const s of r.note) { out.push({ step: i, auto: 1, p: s.pts.flatMap((q, m) => [f(q[0]), f(q[1]), f(t0 + (s.t[m] / L) * write, 4), f(nib(s, m) * 0.72, 4)]) }); t0 += (s.t.at(-1) / L) * write; }
      T += THINK;
    }
    if (r.morph) {
      const { fx, sfx, dots, side, ...m } = r.morph; morphs.push({ t: f(T), ...m });
      fx.forEach((e) => FX.push({ ...e, t: f(T + e.t) })); sfx.forEach((e) => SFX.push({ ...e, t: T + e.t }));
      if (dots) DOTS.push({ ...dots, t: f(T + dots.t), row: i });
      if (side) { const g = DOTS.find((q) => q.row === side.row); if (!g) throw new Error(`step ${i + 1}: "side" points at a step with no dots`); g.side = f(T + side.t); }
      T += r.morph.len;
      r.strokes.filter((s) => s.auto).forEach((s) => out.push({ step: i, auto: 1, p: s.pts.flatMap((q, m) => [f(q[0]), f(q[1]), f(T, 4), f(nib(s, m), 4)]) }) && s.struck && (s.index = out.length - 1));
      if (r.pen.length) T += 0.45;
    }
    r.pen.forEach((s, j) => {
      if (prev && j) T += lift(prev, s.pts[0]) * K;
      if (s.pause) T += s.pause;
      const t0 = T; if (s.struck) s.index = out.length;
      out.push({ step: i, p: s.pts.flatMap((q, m) => {
        const w = nib(s, m);
        return [f(q[0]), f(q[1]), f(t0 + s.t[m] * K, 4), f(w, 4)];
      }) });
      T += s.t.at(-1) * K; prev = s.pts.at(-1);
      const [x, y] = centre([s]);
      if (s.c === '~') { FX.push({ k: 'spark', t: f(T), x: f(x), y: f(y), s: 1.2 }); SFX.push({ k: 'ding', t: T }); }
      if (s.c === '!' && s === r.pen.at(-1)) { FX.push({ k: 'shake', t: f(T), s: 1 }); SFX.push({ k: 'buzz', t: T }); }
      if (p.steps[i].box && s === r.pen.at(-1)) { FX.push({ k: 'confetti', t: f(T), x: f(x), y: f(y), s: 1 }); SFX.push({ k: 'tada', t: T }); }
    });
    for (const a of r.after) { // struck out top and bottom: up in smoke, leaving a faint trace
      const [x, y] = centre(a.g); FX.push({ k: 'smoke', t: f(T + a.t), x: f(x), y: f(y), s: 0.7 }); SFX.push({ k: 'puff', t: T + a.t });
      DIM.push({ t: f(T + a.t + 0.08), i: a.g.map((s) => s.index) });
    }
    if (r.dots) { DOTS.push({ ...r.dots, t: f(T + r.dots.t), row: i }); SFX.push(...plinks(r.dots, T + r.dots.t)); }
    T += r.tail;
    steps[i].end = f(T);
    if (i < rows.length - 1) T += p.steps[i].pause ?? 1.2;
  });
  const D = p.duration;
  fs.writeFileSync(path.join(dir, 'data.js'), `// Generated by tools/build.mjs\nexport const DURATION = ${D};\nexport const STEPS = ${JSON.stringify(steps)};\n// each stroke: flat [x, y, time, width, ...]\nexport const STROKES = ${JSON.stringify(out.map((s) => s.p))};\n// 0 = working (blue), 1 = reminder (green), 2 = mistake (red)\nexport const INKS = ${JSON.stringify(out.map((s) => inkOf(p.steps[s.step])))};\n// 1 = arrives by itself, not written by the pen\nexport const AUTO = ${JSON.stringify(out.map((s) => s.auto || 0))};\nexport const TIMING = ${JSON.stringify({ DROP, CLASH, SETTLE, GLIDE, PTS })};\n// symbols gliding from row to row: a -> b, flat [x, y, width, ...]\nexport const MORPHS = ${JSON.stringify(morphs)};\nexport const FX = ${JSON.stringify(FX)};\n// squares of dots, and strokes that fade once struck out\nexport const DOTS = ${JSON.stringify(DOTS)};\nexport const DIM = ${JSON.stringify(DIM)};\n// thought bubbles round the side notes\nexport const BUBBLES = ${JSON.stringify(BUBBLES)};\n`);
  wav(path.join(dir, 'scratch.wav'), out.filter((s) => !s.auto).map((s) => s.p), D);
  effects(path.join(dir, 'effects.wav'), SFX, D);
  let step = 0; const label = (s, i) => s.kicker || (s.trap ? 'The trap' : s.aside ? 'Side note' : i ? `Step ${++step}` : 'The challenge');
  const cap = p.steps.map((s, i) => `      <div id="s${i}" class="cap${s.trap ? ' trap' : s.aside ? ' aside' : ''}"><div class="kicker">${label(s, i)}</div>${s.caption}</div>`).join('\n');
  // Captions lead the pen slightly and swap in the gap before each step
  const starts = steps.map((s, i) => (i ? f(s.t - Math.min(1.3, (p.steps[i - 1].pause ?? 1.2) * 0.68)) : 0));
  fs.writeFileSync(path.join(dir, 'index.html'), fs.readFileSync(path.join(ROOT, 'shared/template.html'), 'utf8')
    .replaceAll('{{D}}', D).replace('{{KICKER}}', p.kicker).replace('{{EQUATION}}', equation(p)).replace('{{CAPTIONS}}', cap).replace('{{STARTS}}', JSON.stringify(starts)).replace('{{MUSIC}}', music(dir, p, SFX, D)));
  for (const n of ['scene.js', 'style.css', 'vendor', 'fonts']) copy(path.join(ROOT, 'shared', n), path.join(dir, n));
  console.log(`${path.basename(dir)}: ${D}s, ${out.length} strokes, ${morphs.length} transformations, pen at ${(1 / K).toFixed(2)}x natural speed, page ${(-rows.at(-1).bottom).toFixed(1)} units`);
}

// Pen-on-paper: filtered noise that follows pen speed, with a small tap on each touch-down
function wav(file, strokes, D) {
  const SR = 48000, N = D * SR, env = new Float32Array(N), buf = new Float32Array(N), r = rng(77);
  strokes.forEach((q) => {
    for (let i = 4; i < q.length; i += 4) {
      const a = q[i - 2], b = q[i + 2], v = Math.hypot(q[i] - q[i - 4], q[i + 1] - q[i - 3]) / Math.max(1e-4, b - a);
      const e = Math.min(1, v / 9) ** 0.7; for (let k = Math.floor(a * SR); k < b * SR && k < N; k++) env[k] = e;
    }
    const k0 = Math.floor(q[2] * SR); for (let k = 0; k < 900 && k0 + k < N; k++) buf[k0 + k] += 0.16 * Math.exp(-k / 160) * Math.sin(k * 0.045) + 0.05 * Math.exp(-k / 60) * (r() * 2 - 1);
  });
  let e = 0, lp = 0, lp2 = 0, hp = 0, g = 0;
  for (let k = 0; k < N; k++) {
    e += (env[k] - e) * 0.004; const w = r() * 2 - 1;
    lp += (w - lp) * 0.42; lp2 += (lp - lp2) * 0.42; hp += (lp2 - hp) * 0.16; g += ((r() * 2 - 1) - g) * 0.012;
    buf[k] += (lp2 - hp) * e * 0.34 * (0.75 + 2.2 * Math.abs(g));
  }
  const o = Buffer.alloc(44 + N * 2); o.write('RIFF', 0); o.writeUInt32LE(36 + N * 2, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(1, 22); o.writeUInt32LE(SR, 24); o.writeUInt32LE(SR * 2, 28); o.writeUInt16LE(2, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(N * 2, 40);
  for (let k = 0; k < N; k++) o.writeInt16LE(Math.max(-1, Math.min(1, buf[k])) * 32000, 44 + k * 2);
  fs.writeFileSync(file, o);
}

// node tools/build.mjs [short ...]   no names = all of them
const only = process.argv.slice(2);
const shorts = path.join(ROOT, 'shorts');
fs.readdirSync(shorts).sort().filter((d) => fs.existsSync(path.join(shorts, d, 'puzzle.json')) && (!only.length || only.includes(d))).forEach((d) => build(path.join(shorts, d)));
