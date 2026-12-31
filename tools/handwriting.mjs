// Maths markup -> single-stroke Hershey glyphs -> humanised pen strokes.
// Markup: ^{..}  \frac{..}{..}  \sqrt{..}  (..) stretch to fit  * is a centred dot
// \cancel{..} strikes through after the row is written   ~ is a tick   ! is a ringed cross (wrong)
// Tags say what carries over between steps (see README "Transformations"):
//   @k7  tags one symbol, or just the sign of @k\sqrt{} @k\frac{}{} @k( )      [k:...] tags a whole group
//   keys "ab>c": arrives from everything tagged a or b above, and is called c from here on
// Layout units: 1 = height of a capital/digit. y is up, baseline at 0.
import fs from 'node:fs';
const FONT = JSON.parse(fs.readFileSync(new URL('./hershey-futural.json', import.meta.url)));

export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// Written the way a hand does it, not the way the plotter data is ordered
const REORDER = { a: [1, 0], 7: [1, 0] };
function glyph(ch) {
  if (ch === '*') return { w: 0.5, strokes: [[[0.22, 0.42], [0.28, 0.44], [0.27, 0.38], [0.22, 0.41]]] };
  if (ch === '~') return { w: 1.25, strokes: [[[0.4, 0.42], [0.62, 0.05], [1.2, 1.05]]] };
  if (ch === '!') { // ringed, so it can't be read as the letter x
    const ring = Array.from({ length: 25 }, (_, i) => { const a = 1.2 + (i / 24) * 6.6; return [1.12 + 0.62 * Math.cos(a), 0.5 + 0.62 * Math.sin(a)]; });
    return { w: 1.95, late: true, strokes: [[[0.86, 0.78], [1.38, 0.22]], [[1.38, 0.78], [0.86, 0.22]], ring] };
  }
  const g = FONT[ch]; if (!g) throw new Error(`No glyph for "${ch}"`);
  let strokes = g.d.split('M').filter((s) => s.trim()).map((s) => s.replace(/L/g, ' ').trim().split(/\s+/).map((p) => { const [x, y] = p.split(',').map(Number); return [x / 21, (22 - y) / 21]; }));
  if (REORDER[ch]) strokes = REORDER[ch].map((i) => strokes[i]);
  return { w: (2 * g.o) / 21, strokes };
}

// ---- parse ----
function parse(src) {
  let i = 0, inst = 0, pend = null;
  const tag = (spec) => { const [a, b] = spec.split('>'); return { in: [...a], out: b ?? a[0], inst: ++inst }; };
  const group = () => { if (src[i] !== '{') throw new Error(`Expected { at ${i} in ${src}`); i++; const n = seq('}'); i++; return n; };
  function seq(end) {
    const out = [];
    while (i < src.length && src[i] !== end) {
      const c = src[i];
      if (c === ' ') { i++; continue; }
      if (c === '@') { const j = src[i + 1] === '{' ? src.indexOf('}', i) : i + 1; pend = tag(src.slice(i + 1, j + 1).replace(/[{}]/g, '')); i = j + 1; continue; }
      const mine = pend, had = out.length; pend = null;
      if (c === '[') { const j = src.indexOf(':', i), g = tag(src.slice(i + 1, j)); i = j + 1; const a = seq(']'); i++; out.push({ t: 'grp', a, tag: g }); }
      else if (src.startsWith('\\frac', i)) { i += 5; out.push({ t: 'frac', a: group(), b: group() }); }
      else if (src.startsWith('\\sqrt', i)) { i += 5; out.push({ t: 'sqrt', a: group() }); }
      else if (src.startsWith('\\cancel', i)) { i += 7; out.push({ t: 'cancel', a: group(), id: ++inst }); }
      else if (c === '(') { i++; const body = seq(')'); i++; out.push({ t: 'paren', a: body }); }
      else if (c === '^') { i++; out.push({ t: 'sup', base: out.pop(), a: group() }); }
      else { i++; out.push({ t: 'ch', c }); }
      if (mine && out.length > had) out.at(-1).tag = mine;
    }
    return out;
  }
  return seq(undefined);
}

// ---- layout: each box = { w, up, down, strokes } ----
const move = (b, dx, dy, k = 1) => b.strokes.map((s) => ({ ...s, k: s.k * k, pts: s.pts.map(([x, y]) => [x * k + dx, y * k + dy]) }));
const AXIS = 0.43;
function layout(raw, R) {
  // a group holding one symbol spaces like that symbol
  const nodes = raw.map((n) => { const m = n.t === 'grp' && n.a.length === 1 && n.a[0].t === 'ch' ? n.a[0] : n; return { t: m.t, c: m.c, n }; });
  let x = 0, up = 0.6, down = 0; const strokes = [];
  nodes.forEach((n, idx) => {
    const op = n.t === 'ch' && '+-=*><'.includes(n.c);
    const gap = op && n.c !== '*' && idx > 0 && !(n.c === '-' && nodes[idx - 1].c === '=') ? 0.1 : 0;
    const b = box(n.n, R);
    if (n.c === '-' && (idx === 0 || nodes[idx - 1].c === '=')) { b.w = 0.72; b.strokes = move(b, 0.02, 0).map((s) => ({ ...s, pts: [[0.12, 0.43], [0.62, 0.43]] })); } // minus sign, not subtraction
    x += gap; strokes.push(...move(b, x, 0)); x += b.w + (n.c === '=' ? 0.1 : gap);
    up = Math.max(up, b.up); down = Math.max(down, b.down);
  });
  return { w: x, up, down, strokes };
}
function box(n, R) {
  const b = shape(n, R);
  return { ...b, strokes: b.strokes.map(({ own, ...s }) => (n.tag && !s.late && (own || n.t === 'grp') ? { ...s, tags: [n.tag, ...(s.tags || [])] } : s)) };
}
function shape(n, R) {
  if (n.t === 'grp') return layout(n.a, R);
  if (n.t === 'ch') {
    const g = glyph(n.c), id = R();
    return { w: g.w * 0.94, up: 'axn+-=*><'.includes(n.c) ? 0.7 : n.c === '!' ? 1.12 : 1, down: 0, strokes: g.strokes.map((pts) => ({ pts, k: 1, g: id, c: n.c, late: g.late, own: 1 })) };
  }
  if (n.t === 'frac') {
    const k = 0.78, a = layout(n.a, R), b = layout(n.b, R), w = Math.max(a.w, b.w) * k + 0.2, g = 0.17, id = R();
    const ay = AXIS + g + a.down * k, by = AXIS - g - b.up * k;
    return { w: w + 0.06, up: ay + a.up * k, down: -(by - b.down * k), strokes: [
      ...move(a, 0.03 + (w - a.w * k) / 2, ay, k),
      { pts: [[0.03, AXIS], [w + 0.03, AXIS]], k: 1, g: id, c: 'bar', own: 1 },
      ...move(b, 0.03 + (w - b.w * k) / 2, by, k)] };
  }
  if (n.t === 'cancel') {
    const a = layout(n.a, R);
    return { ...a, strokes: [...a.strokes.map((s) => ({ ...s, struck: n.id })), { struck: n.id, pts: [[-0.02, -0.12 - a.down], [a.w + 0.04, a.up + 0.06]], k: 1, g: R(), c: 'bar', late: true }] };
  }
  if (n.t === 'paren') {
    const a = layout(n.a, R), top = Math.max(1.12, a.up + 0.08), bot = -Math.max(0.16, a.down + 0.08), h = top - bot, bow = 0.13 + 0.06 * h, pw = bow + 0.13;
    const arc = (dir, x0) => Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [x0 - dir * bow * Math.sin(Math.PI * u) ** 0.8, top - h * u]; });
    return { w: a.w + 2 * pw, up: top, down: -bot, strokes: [
      { pts: arc(1, pw - 0.02), k: 1, g: R(), c: '(', own: 1 }, ...move(a, pw, 0), { pts: arc(-1, pw + a.w + 0.02), k: 1, g: R(), c: ')', own: 1 }] };
  }
  if (n.t === 'sup') {
    const b = box(n.base, R), k = 0.56, a = layout(n.a, R), y = Math.max(0.62, b.up - 0.38), gap = n.base.t === 'paren' || (n.base.t === 'grp' && n.base.a.at(-1).t === 'paren') ? 0.13 : 0.02;
    return { w: b.w + a.w * k + gap + 0.04, up: Math.max(b.up, y + a.up * k), down: b.down, strokes: [...b.strokes, ...move(a, b.w + gap, y, k)] };
  }
  if (n.t === 'sqrt') {
    const a = layout(n.a, R), top = a.up + 0.18, bot = -a.down;
    return { w: a.w + 0.62, up: top, down: a.down, strokes: [
      { pts: [[0.05, 0.42], [0.17, 0.5], [0.32, bot], [0.52, top], [a.w + 0.6, top]], k: 1, g: R(), c: 'sqrt', own: 1 }, ...move(a, 0.55, 0)] };
  }
}

// ---- curves ----
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Catmull-Rom through gentle vertices; sharp vertices stay corners
function smooth(pts, step) {
  if (pts.length > 2) pts = pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 1e-6);
  const corner = pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return true;
    const a = pts[i - 1], b = pts[i + 1], t = Math.abs(Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])));
    return t > 1.13;
  });
  const closed = pts.length > 4 && dist(pts[0], pts.at(-1)) < 1e-6;
  const tan = pts.map((p, i) => {
    if (!corner[i]) return [(pts[i + 1][0] - pts[i - 1][0]) / 2, (pts[i + 1][1] - pts[i - 1][1]) / 2];
    if (closed && (i === 0 || i === pts.length - 1)) return [(pts[1][0] - pts.at(-2)[0]) / 2, (pts[1][1] - pts.at(-2)[1]) / 2];
    return null;
  });
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d) || 1e-9;
    const fit = (t) => { if (!t) return d; const m = Math.hypot(...t) || 1e-9, k = Math.min(1, L / m); return [t[0] * k, t[1] * k]; };
    const ta = fit(tan[i]), tb = fit(tan[i + 1]), n = Math.max(1, Math.ceil(L / step));
    for (let j = 1; j <= n; j++) {
      const u = j / n, u2 = u * u, u3 = u2 * u, h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, -2 * u3 + 3 * u2, u3 - u2];
      out.push([0, 1].map((c) => h[0] * a[c] + h[1] * ta[c] + h[2] * b[c] + h[3] * tb[c]));
    }
  }
  return out;
}

// One wobble per glyph instance, so no two 2s match
function humanise(strokes, seed) {
  return strokes.map((s) => {
    const r = rng(Math.floor(s.g * 1e9) + seed), n = () => r() * 2 - 1;
    const long = s.c === 'bar' || s.c === 'sqrt';
    const slant = long ? 0 : 0.13 + 0.05 * n(), rot = (long ? 0.018 : 0.035) * n(), sc = long ? 1 : 1 + 0.045 * n(), dy = 0.028 * n() * s.k;
    const ph = [r(), r(), r(), r()].map((v) => v * 6.28), amp = 0.017 * s.k;
    const pts = smooth(s.pts, 0.022);
    const cx = pts.reduce((q, p) => q + p[0], 0) / pts.length, y0 = Math.min(...pts.map((p) => p[1]));
    return { ...s, pts: pts.map(([x, y]) => {
      let X = (x - cx) * sc, Y = (y - y0) * sc;
      X += slant * Y; const q = X - rot * Y; Y = Y + rot * X; X = q;
      const f = 5.2 / s.k;
      return [cx + X - slant * 0.35 * s.k + amp * (Math.sin(f * y + ph[0]) + 0.5 * Math.sin(2.3 * f * x + ph[1])), y0 + Y + dy + amp * (Math.sin(f * x + ph[2]) + 0.5 * Math.sin(2.1 * f * y + ph[3]))];
    }) };
  });
}

export function write(src, seed) {
  const R = rng(seed), b = layout(parse(src), R);
  return { ...b, strokes: humanise(b.strokes, seed) };
}
export function text(str, seed) { // plain words, for the note at the top of a thought bubble
  const R = rng(seed), strokes = []; let x = 0;
  for (const c of str) { if (c === ' ') { x += 0.5; continue; } const g = glyph(c), id = R(); strokes.push(...g.strokes.map((pts) => ({ pts: pts.map(([a, b]) => [a + x, b]), k: 1, g: id, c }))); x += g.w * 0.94; }
  return { w: x, strokes: humanise(strokes, seed) };
}
export function loop(x0, y0, x1, y1, seed) { // hand-drawn ring round an answer
  const r = rng(seed), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2, n = 160, pts = [];
  const p = r() * 6;
  for (let i = 0; i <= n; i++) { const u = i / n, th = 2.1 + u * 6.75, g = 1 + 0.05 * (u - 0.5) + 0.012 * Math.sin(th * 2 + p); const c = Math.cos(th), s = Math.sin(th), e = 0.72; pts.push([cx + a * g * Math.sign(c) * Math.abs(c) ** e, cy + b * g * Math.sign(s) * Math.abs(s) ** e]); }
  return smooth(pts, 0.03);
}
