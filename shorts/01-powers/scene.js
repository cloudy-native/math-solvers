// Pen, paper and ink. Everything is a pure function of time, driven by HyperFrames' hf-seek.
import * as THREE from 'three';
import { DURATION, STEPS, STROKES, INKS, AUTO, MORPHS, TIMING, FX, DOTS, DIM, BUBBLES } from './data.js';
const W = 1080, H = 1920, BAND = 620; // canvas starts below the header panels: Chrome clips a WebGL canvas that has an opaque box over it
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H - BAND, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf3f1ea);
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 200);
camera.setViewOffset(W, H, 0, BAND, W, H - BAND);

// ---- light ----
scene.add(new THREE.HemisphereLight(0xffffff, 0xe8e2d4, 1.9));
const sun = new THREE.DirectionalLight(0xfff4e2, 1.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006;
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
scene.add(sun, sun.target);

// ---- squared exercise paper (1 tile = 2 units = 4 squares) ----
const tile = document.createElement('canvas'); tile.width = tile.height = 512;
{ const c = tile.getContext('2d'); c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, 512, 512);
  let s = 5; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(120,110,90,${r() * 0.05})`; c.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
  c.strokeStyle = 'rgba(96,150,205,0.42)'; c.lineWidth = 2.6;
  for (let i = 0; i < 4; i++) { const p = 64 + i * 128; c.beginPath(); c.moveTo(p, 0); c.lineTo(p, 512); c.moveTo(0, p); c.lineTo(512, p); c.stroke(); } }
const tex = new THREE.CanvasTexture(tile); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(40, 200); tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
const paper = new THREE.Mesh(new THREE.PlaneGeometry(80, 400), new THREE.MeshLambertMaterial({ map: tex }));
paper.receiveShadow = true; scene.add(paper);
const margin = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 400), new THREE.MeshBasicMaterial({ color: 0xe58a8a })); margin.position.set(-4.45, 0, 0.002); scene.add(margin);

// ---- thought bubbles: side notes happen in here, off the squared paper ----
const MINT = new THREE.MeshLambertMaterial({ color: 0xe3f5e6 }), EDGE = new THREE.MeshBasicMaterial({ color: 0x5fae7c, side: THREE.DoubleSide });
function cloud(w, h) { // puffs along a rounded box, w x h, from (0, 0) down to (w, -h)
  const r = Math.min(0.55, h / 2), walk = [], per = 2 * (w + h) - 8 * r + 2 * Math.PI * r;
  const at = (s) => { // distance along the outline -> point, clockwise from the top left
    const side = [w - 2 * r, h - 2 * r, w - 2 * r, h - 2 * r], c = [[w - r, -r], [w - r, r - h], [r, r - h], [r, -r]], d = [[1, 0], [0, -1], [-1, 0], [0, 1]], from = [[r, 0], [w, -r], [w - r, -h], [0, r - h]], q = (Math.PI / 2) * r;
    for (let i = 0; i < 4; i++) { if (s <= side[i]) return [from[i][0] + d[i][0] * s, from[i][1] + d[i][1] * s]; s -= side[i]; if (s <= q) { const a = Math.PI / 2 - i * Math.PI / 2 - s / r; return [c[i][0] + Math.cos(a) * r, c[i][1] + Math.sin(a) * r]; } s -= q; }
    return [r, 0];
  };
  const n = Math.round(per / 0.95), out = []; for (let i = 0; i < n; i++) walk.push(at((i / n) * per));
  walk.forEach((a, i) => { const b = walk[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1]; for (let j = 0; j < 14; j++) { const u = j / 14, k = 0.24 * Math.pow(Math.sin(Math.PI * u), 0.7) * (0.85 + 0.3 * ((i * 7) % 5) / 5); out.push([a[0] + dx * u - dy * k, a[1] + dy * u + dx * k]); } });
  return out;
}
function patch(pts, z) { // filled shape with a drawn edge
  const g = new THREE.Group(), fill = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), MINT); fill.receiveShadow = true; g.add(fill);
  const v = [], ix = [], n = pts.length, R = 0.035;
  pts.forEach(([x, y], i) => { const [a, b] = pts[(i + 1) % n], L = Math.hypot(a - x, b - y) || 1, nx = -(b - y) / L * R, ny = (a - x) / L * R, k = v.length / 3; v.push(x + nx, y + ny, 0, x - nx, y - ny, 0, a + nx, b + ny, 0, a - nx, b - ny, 0); ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); const c = v.length / 3; v.push(x, y, 0); for (let j = 0; j < 8; j++) { v.push(x + Math.cos(j * Math.PI / 4) * R, y + Math.sin(j * Math.PI / 4) * R, 0); ix.push(c, c + 1 + j, c + 1 + ((j + 1) % 8)); } });
  const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); e.setIndex(ix);
  const edge = new THREE.Mesh(e, EDGE); edge.position.z = 0.001; g.add(edge); g.position.z = z; scene.add(g); return g;
}
const ball = (r) => Array.from({ length: 40 }, (_, i) => [Math.cos(i * Math.PI / 20) * r, Math.sin(i * Math.PI / 20) * r]);
const THOUGHTS = BUBBLES.flatMap((b) => {
  const put = (g, x, y, t) => { g.position.x = x; g.position.y = y; return { g, t }; }, px = 0.9;
  return [put(patch(ball(0.12), 0.003), b.x0 + px - 0.3, b.y1 + 0.78, b.t), put(patch(ball(0.2), 0.003), b.x0 + px, b.y1 + 0.42, b.t + 0.1),
    put(patch(cloud(b.x1 - b.x0, b.y1 - b.y0).map(([x, y]) => [x - px, y]), 0.003), b.x0 + px, b.y1, b.t + 0.2)];
});
function drawThoughts(t) { for (const { g, t: at } of THOUGHTS) { const e = clamp((t - at) / 0.3) - 1, s = 1 + 2.2 * e * e * e + 1.2 * e * e; g.visible = t > at; g.scale.set(Math.max(0.001, s), Math.max(0.001, s), 1); } }

// ---- ink: one ribbon whose triangles are laid down in writing order ----
const INK = [new THREE.Color(0x1b2fa8), new THREE.Color(0x14763a), new THREE.Color(0xc4271b), new THREE.Color(0xe57200)], tint = [];
const pos = [], idx = [], stamp = []; // stamp[i] = time at which index triple i appears
const CAPN = 10;
function disc(x, y, r, t) { const c = pos.length / 3; pos.push(x, y, 0); for (let i = 0; i < CAPN; i++) { const a = (i / CAPN) * Math.PI * 2; pos.push(x + Math.cos(a) * r, y + Math.sin(a) * r, 0); } for (let i = 0; i < CAPN; i++) { idx.push(c, c + 1 + i, c + 1 + ((i + 1) % CAPN)); stamp.push(t); } }
const range = []; // where each stroke's vertices live
STROKES.forEach((q, si) => {
  const v0 = pos.length / 3;
  const n = q.length / 4;
  for (let i = 0; i < n; i++) {
    const [x, y, t, w] = q.slice(i * 4, i * 4 + 4);
    disc(x, y, w / 2, t); // round joints and caps
    if (i < n - 1) {
      const [x2, y2, t2, w2] = q.slice(i * 4 + 4, i * 4 + 8), L = Math.hypot(x2 - x, y2 - y) || 1, nx = -(y2 - y) / L / 2, ny = (x2 - x) / L / 2, b = pos.length / 3;
      pos.push(x + nx * w, y + ny * w, 0, x - nx * w, y - ny * w, 0, x2 + nx * w2, y2 + ny * w2, 0, x2 - nx * w2, y2 - ny * w2, 0);
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); stamp.push(t2, t2);
    }
  }
  while (tint.length < pos.length) tint.push(...INK[INKS[si]].toArray());
  range.push([v0, pos.length / 3]);
});
const inkGeo = new THREE.BufferGeometry();
inkGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); inkGeo.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); inkGeo.setIndex(idx);
const ink = new THREE.Mesh(inkGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); ink.position.z = 0.006; ink.frustumCulled = false; scene.add(ink);
const inkCount = (t) => { let a = 0, b = stamp.length; while (a < b) { const m = (a + b) >> 1; stamp[m] <= t ? (a = m + 1) : (b = m); } return a * 3; };

// ---- transformations: a second ribbon, redrawn each frame while symbols travel ----
const N = TIMING.PTS, SIDES = 8, VP = SIDES + 5, IP = SIDES * 3 + 6, ORANGE = new THREE.Color(0xe57200), BRIGHT = new THREE.Color(0x2f8cff);
const most = Math.max(1, ...MORPHS.map((m) => m.items.length + m.cancel.reduce((s, c) => s + c.strokes.length + 9, 0)));
const mPos = new Float32Array(most * N * VP * 3), mCol = new Float32Array(most * N * VP * 3), mIdx = new Uint32Array(most * N * IP);
for (let i = 0; i < most * N; i++) { const b = i * VP; let k = i * IP; for (let j = 0; j < SIDES; j++) { mIdx[k++] = b; mIdx[k++] = b + 1 + j; mIdx[k++] = b + 1 + ((j + 1) % SIDES); } const q = b + SIDES + 1; mIdx.set([q, q + 1, q + 2, q + 1, q + 3, q + 2], k); }
const mGeo = new THREE.BufferGeometry();
mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3).setUsage(THREE.DynamicDrawUsage)); mGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3).setUsage(THREE.DynamicDrawUsage)); mGeo.setIndex(new THREE.BufferAttribute(mIdx, 1));
const moving = new THREE.Mesh(mGeo, ink.material); moving.position.z = 0.014; moving.frustumCulled = false; scene.add(moving);
let used = 0; const col = new THREE.Color();
function ribbon(at, c) { // at(i) -> [x, y, width]
  let p = at(0);
  for (let i = 0; i < N; i++) {
    const q = i < N - 1 ? at(i + 1) : p, b = (used * N + i) * VP * 3, [x, y, w] = p, L = Math.hypot(q[0] - x, q[1] - y) || 1, nx = -(q[1] - y) / L / 2, ny = (q[0] - x) / L / 2;
    let k = b; const put = (u, v) => { mPos[k] = u; mPos[k + 1] = v; mPos[k + 2] = 0; mCol[k] = c.r; mCol[k + 1] = c.g; mCol[k + 2] = c.b; k += 3; };
    put(x, y); for (let j = 0; j < SIDES; j++) { const a = (j / SIDES) * Math.PI * 2; put(x + Math.cos(a) * w / 2, y + Math.sin(a) * w / 2); }
    put(x + nx * w, y + ny * w); put(x - nx * w, y - ny * w); put(q[0] + nx * q[2], q[1] + ny * q[2]); put(q[0] - nx * q[2], q[1] - ny * q[2]);
    p = q;
  }
  used++;
}
function drawMorphs(t) {
  used = 0; const { DROP, CLASH } = TIMING;
  for (const m of MORPHS) {
    const s = t - m.t; if (s < 0 || s >= m.len + 0.004) continue; // a hair of overlap, so there's never a frame between this and the still ink
    const clash = m.cancel.length > 0, dy = m.dy * ease(s / DROP), start = clash ? DROP + CLASH : 0;
    for (const it of m.items) {
      if (it.k === 'stamp' && s < it.s) continue;
      const v = clamp((s - it.s) / it.d), u = it.k === 'stamp' ? v * v * v : ease(v), { a, b } = it, d = it.drop ? dy : 0;
      if (it.s > start + 0.5 && v <= 0) continue; // results stay out of sight until their turn
      // things moving sideways bow apart, so two that swap places don't collide
      const mid = (N >> 1) * 3, dx = b[mid] - a[mid], bow = Math.sin(Math.PI * u) * 0.55 * Math.sign(dx) * clamp((Math.abs(dx) - 0.6) / 1.4);
      if (it.k === 'stamp') col.copy(ORANGE); else col.copy(INK[it.ink[0]]).lerp(INK[it.ink[1]], u).lerp(BRIGHT, 0.85 * Math.sin(Math.PI * u)); // brighter in flight, to stand out from what it passes over
      ribbon((i) => { const k = i * 3; return [lerp(a[k], b[k], u), lerp(a[k + 1] + d, b[k + 1], u) + bow, lerp(a[k + 2], b[k + 2], u)]; }, col);
    }
    for (const c of m.cancel) {
      const cx = c.at[0], cy = c.at[1] + dy, v = clamp((s - DROP - 0.4) / (CLASH - 0.4)), z = 1 + 0.14 * Math.sin(Math.PI * clamp(v / 0.45)) - Math.pow(clamp((v - 0.3) / 0.7), 2.2); // lean back, then slam together
      if (s < DROP + CLASH) {
        col.copy(INK[0]).lerp(ORANGE, ease((s - DROP * 0.55) / 0.45));
        const fat = 1 + 0.35 * ease((s - DROP * 0.55) / 0.45);
        for (const a of c.strokes) ribbon((i) => { const k = i * 3; return [cx + (a[k] - c.at[0]) * z, cy + (a[k + 1] - c.at[1]) * z, a[k + 2] * fat * Math.max(0.35, z)]; }, col);
      }
    }
  }
  mGeo.setDrawRange(0, used * N * IP); moving.visible = used > 0;
  if (used) { mGeo.attributes.position.needsUpdate = true; mGeo.attributes.color.needsUpdate = true; }
}

// ---- particles: smoke, sparks, confetti and dots, all closed-form in time ----
const MAXP = 1400, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 4), pDat = new Float32Array(MAXP * 3);
const pGeo = new THREE.BufferGeometry();
for (const [n, a, k] of [['position', pPos, 3], ['aCol', pCol, 4], ['aDat', pDat, 3]]) pGeo.setAttribute(n, new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
const particles = new THREE.Points(pGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { k: { value: H / 2 / Math.tan(Math.PI / 12) } },
  vertexShader: `attribute vec4 aCol; attribute vec3 aDat; varying vec4 c; varying vec3 d; uniform float k;
    void main() { c = aCol; d = aDat; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = aDat.x * k / -m.z; }`,
  // d.y = kind: 0 smoke, 1 confetti, 2 spark, 3 dot   d.z = seed or angle
  fragmentShader: `varying vec4 c; varying vec3 d;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 p = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0; float a = 1.0; vec3 q = c.rgb;
      if (d.y < 0.5) { float w = n(p * 1.9 + d.z) * 0.65 + n(p * 4.3 + d.z * 1.7) * 0.35; float l = length(p) + (w - 0.5) * 0.5; a = smoothstep(0.92, 0.62, l); q = mix(q * 0.62, vec3(1.0), clamp(0.62 + 0.45 * p.y - 0.3 * p.x + (w - 0.5) * 0.7, 0.0, 1.0)); }
      else if (d.y < 1.5) { float s = sin(d.z), o = cos(d.z); p = mat2(o, s, -s, o) * p; if (abs(p.x) > 0.85 || abs(p.y) > 0.15 + 0.4 * abs(cos(d.z * 1.7))) discard; }
      else if (d.y < 2.5) { float l = length(p); a = pow(max(0.0, 1.0 - l), 1.5) + 0.8 * max(0.0, 1.0 - 9.0 * min(abs(p.x), abs(p.y))) * max(0.0, 1.0 - l); }
      else { a = smoothstep(1.0, 0.86, length(p)); if (d.y > 3.5) a *= smoothstep(0.02, -0.04, p.x); }
      gl_FragColor = vec4(q, min(1.0, a) * c.a); if (gl_FragColor.a < 0.004) discard;
      #include <colorspace_fragment>
    }` }));
particles.position.z = 0.2; // clear of the paper, which the camera sees at a tilt
 particles.frustumCulled = false; particles.renderOrder = 5; scene.add(particles);
let np = 0;
function dab(x, y, z, size, c, alpha, kind, seed) { if (np >= MAXP || alpha <= 0) return; pPos.set([x, y, z], np * 3); pCol.set([c.r, c.g, c.b, alpha], np * 4); pDat.set([size, kind, seed], np * 3); np++; }
const rnd = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const SMOKE = [new THREE.Color(0x8b93a8), new THREE.Color(0xc9cdd8)], PARTY = [0xffc83d, 0xe5402f, 0x2f8cff, 0x23a455, 0x9a4be0].map((c) => new THREE.Color(c)), GOLD = new THREE.Color(0xf5a300), pc = new THREE.Color();
const out3 = (e) => 1 - Math.pow(1 - e, 3);
function drawParticles(t) {
  np = 0;
  for (const g of DOTS) {
    const s = t - g.t; if (s < 0) continue; const total = g.c * g.r, fall = g.d - (g.lit ? 0.35 : 0) - 0.2;
    for (let i = 0; i < total; i++) {
      const c = i % g.c, r = Math.floor(i / g.c), e = clamp((s - (i / total) * fall) / 0.22); if (e <= 0) continue;
      const turn = g.lit ? g.lit.indexOf(i) : -1, on = turn < 0 ? 0 : clamp((s - fall - 0.25 - turn * 0.08) / 0.2);
      const lit = g.side !== undefined && c === 0 ? Math.sin(Math.PI * clamp((t - g.side - r * 0.07) / 1.5)) : on * 0.63; // one side of the square lights up, or a chosen few stay lit
      const pop = 1 + 2.70158 * Math.pow(e - 1, 3) + 1.70158 * Math.pow(e - 1, 2);
      dab(g.x + (c - (g.c - 1) / 2) * g.p, g.y - (r - (g.r - 1) / 2) * g.p, 0, g.p * 0.72 * pop * (1 + (turn < 0 ? 0.35 : 0.12) * lit), pc.copy(INK[g.ink]).lerp(ORANGE, Math.min(1, lit * 1.6)), 1, g.half ? 4 : 3, 0);
    }
  }
  FX.forEach((f, q) => {
    const s = t - f.t; if (s < 0 || s > 2.6) return;
    if (f.k === 'smoke' || f.k === 'dust') {
      const big = f.k === 'smoke', n = big ? 22 : 9;
      for (let i = 0; i < n; i++) {
        const a = rnd(q + 1, i) * Math.PI * 2, r = 0.35 + 0.65 * rnd(q + 7, i), life = (big ? 1.7 : 0.55) * (0.65 + 0.35 * rnd(q + 3, i)), e = s / life; if (e >= 1) continue;
        const far = f.s * (big ? 1.15 : 0.6) * r * out3(e), size = f.s * (big ? 0.75 + 0.55 * Math.sqrt(e) : 0.2 + 0.25 * e) * (0.7 + 0.6 * rnd(q + 5, i));
        pc.copy(SMOKE[0]).lerp(SMOKE[1], e);
        dab(f.x + Math.cos(a) * far * 1.25, f.y + Math.sin(a) * far * 0.8 + (big ? 0.75 * e * e + 0.1 * e : 0), 0.02 + i * 0.004, size, pc, (big ? 0.95 : 0.5) * Math.pow(1 - e, 0.9) * clamp(s * 30), 0, rnd(q + 11, i) * 50);
      }
    } else if (f.k === 'spark') {
      for (let i = 0; i < 12; i++) { const e = s / (0.45 + 0.25 * rnd(q, i)); if (e >= 1) continue; const a = (i / 12) * Math.PI * 2 + rnd(q + 2, i) * 0.4, r = f.s * (0.35 + 0.6 * out3(e)); dab(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 0.05, 0.34 * f.s * (1 - e), i % 3 ? GOLD : BRIGHT, 1, 2, 0); }
    } else if (f.k === 'confetti') {
      for (let i = 0; i < 90; i++) { const life = 1.5 + rnd(q, i); if (s > life) continue; const a = Math.PI * (0.08 + 0.84 * rnd(q + 1, i)), v = 4.5 + 5.5 * rnd(q + 2, i), drag = (1 - Math.exp(-1.6 * s)) / 1.6; dab(f.x + Math.cos(a) * v * drag, f.y + Math.sin(a) * v * drag - 2.4 * s * s, 0.2 + rnd(q + 4, i), 0.2 + 0.12 * rnd(q + 3, i), PARTY[i % 5], clamp((life - s) / 0.4), 1, rnd(q + 6, i) * 6 + s * (5 + 7 * rnd(q + 8, i))); }
    }
  });
  pGeo.setDrawRange(0, np); particles.visible = np > 0;
  if (np) for (const n of ['position', 'aCol', 'aDat']) pGeo.attributes[n].needsUpdate = true;
}
const FAINT = new THREE.Color(0xc3c6d2), dimmed = DIM.map(() => -1);
function drawDim(t) {
  DIM.forEach((d, q) => { const u = clamp((t - d.t) / 0.35); if (u === dimmed[q]) return; dimmed[q] = u; const c = inkGeo.attributes.color; for (const i of d.i) { pc.copy(INK[INKS[i]]).lerp(FAINT, u); for (let v = range[i][0]; v < range[i][1]; v++) c.setXYZ(v, pc.r, pc.g, pc.b); } c.needsUpdate = true; });
}
function jolt(t) { // the page jumps when something lands, and shakes its head at a wrong answer
  let x = 0, y = 0; for (const f of FX) { const s = t - f.t; if (s < 0 || s > 0.6) continue; if (f.k === 'bump') y += 0.11 * Math.exp(-s * 13) * Math.cos(s * 48); if (f.k === 'shake') x += 0.2 * Math.exp(-s * 6) * Math.sin(s * 46); } return [x, y];
}

// ---- pen (tip at the origin, body along +y) ----
const pen = new THREE.Group(), body = new THREE.Group(); pen.add(body); scene.add(pen);
const lathe = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 48), mat); m.castShadow = true; body.add(m); return m; };
const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.35, roughness: 0.3 });
const BARREL = [new THREE.Color(0x2545d8), new THREE.Color(0x178a45), new THREE.Color(0xd8301f)];
const barrel = new THREE.MeshPhysicalMaterial({ color: 0xd8301f, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
const dark = new THREE.MeshStandardMaterial({ color: 0x23242b, roughness: 0.75 });
lathe([[0, 0], [0.028, 0.01], [0.036, 0.05], [0.05, 0.2], [0.09, 0.24], [0.2, 0.72]], steel);
lathe([[0.2, 0.72], [0.235, 0.78], [0.262, 1.2], [0.262, 2.5], [0.27, 2.6]], dark);
for (let i = 0; i < 6; i++) lathe([[0.262, 1.1 + i * 0.22], [0.278, 1.13 + i * 0.22], [0.278, 1.19 + i * 0.22], [0.262, 1.22 + i * 0.22]], dark);
lathe([[0.27, 2.6], [0.295, 2.62], [0.295, 2.72], [0.28, 2.74]], steel);
lathe([[0.28, 2.74], [0.29, 3.2], [0.29, 8.6], [0.27, 8.9]], barrel);
lathe([[0.27, 8.9], [0.28, 8.92], [0.28, 9.1], [0.14, 9.16], [0.14, 9.6], [0.12, 9.68], [0, 9.7]], steel);

const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
const PEN = STROKES.filter((_, i) => !AUTO[i]), PINK = INKS.filter((_, i) => !AUTO[i]);
const first = PEN[0], last = PEN[PEN.length - 1], tEnd = last[last.length - 2];
function penAt(t) { // -> [x, y, lift]
  if (t <= first[2]) { const u = ease((t - 0.05) / (first[2] - 0.05)); return [lerp(first[0] + 2.2, first[0], u), lerp(first[1] - 2.6, first[1], u), (1 - u) * 1.6]; }
  if (t >= tEnd) { const u = ease((t - tEnd - 0.15) / 1.1), n = last.length; return [lerp(last[n - 4], 11, u), lerp(last[n - 3], last[n - 3] - 8, u), u * 2.2]; }
  let a = 0, b = PEN.length - 1; while (a < b) { const m = (a + b + 1) >> 1; PEN[m][2] <= t ? (a = m) : (b = m - 1); }
  const q = PEN[a], n = q.length / 4, e = (n - 1) * 4;
  if (t >= q[e + 2]) { // travelling to the next stroke; rests, then moves late in long gaps
    const r = PEN[a + 1], gap = r[2] - q[e + 2], mv = Math.min(gap, 0.65), u = ease((t - (r[2] - mv)) / mv), d = Math.hypot(r[0] - q[e], r[1] - q[e + 1]);
    if (PINK[a] !== PINK[a + 1] || MORPHS.some((m) => m.t > q[e + 2] - 0.01 && m.t < r[2])) { // leave the page: to swap pens, or to stay clear of moving symbols
      const half = Math.min(0.75, gap / 2), out = ease((t - q[e + 2]) / half), back = ease((t - r[2] + half) / half), near = t < r[2] - half, P = near ? [q[e], q[e + 1], out] : [r[0], r[1], 1 - back];
      return [P[0] + (9 - Math.min(0, P[0])) * P[2], P[1] - 5 * P[2], 1.6 * Math.sin(P[2] * Math.PI / 2), near ? PINK[a] : PINK[a + 1]];
    }
    const rest = gap > 0.7 ? 0.22 * ease((t - q[e + 2]) / 0.3) * (1 - u) : 0;
    return [lerp(q[e], r[0], u), lerp(q[e + 1], r[1], u), Math.sin(Math.PI * u) * Math.min(0.55, 0.1 + d * 0.12) + rest];
  }
  let i = 0, j = n - 1; while (i < j) { const m = (i + j + 1) >> 1; q[m * 4 + 2] <= t ? (i = m) : (j = m - 1); }
  const k = i * 4, u = clamp((t - q[k + 2]) / Math.max(1e-6, q[k + 6] - q[k + 2]));
  return [lerp(q[k], q[k + 4], u), lerp(q[k + 1], q[k + 5], u), 0];
}
const smoothPen = (t) => { let x = 0, y = 0; for (let i = -4; i <= 4; i++) { const p = penAt(t + i * 0.05); x += p[0]; y += p[1]; } return [x / 9, y / 9]; };

// ---- camera: follow the row being written, then pull back to show the page ----
const DIST = 10.9 / (W / H) / 2 / Math.tan(Math.PI / 12); // 10.9 units across
const bottom = STEPS[STEPS.length - 1].bottom, FIT = Math.max(1, (-bottom + 0.6) / 9.4);
function camAt(t) {
  let y = STEPS[0].mid - 1.2;
  STEPS.forEach((s, i) => { if (i) y = lerp(y, Math.min(STEPS[0].mid - 1.2, s.mid + 1.1), ease((t - (s.t - 0.9)) / 1.3)); });
  const z = FIT > 1.6 ? 0 : ease((t - tEnd - 0.3) / 1.5); // long solutions stay on the answer
  // band covers the top 500 px and the Shorts UI the bottom, so centre the page between them
  return { y: lerp(y, bottom / 2 + 0.95 * FIT, z), d: DIST * lerp(1, FIT, z), x: lerp(0, 0.1, z) };
}

function renderAt(t) {
  t = Math.min(t, DURATION);
  const [x, y, z] = penAt(t), [sx, sy] = smoothPen(t);
  inkGeo.setDrawRange(0, inkCount(t));
  let k = 0; while (k < PEN.length - 1 && PEN[k + 1][2] <= t) k++;
  barrel.color.copy(BARREL[penAt(t)[3] ?? PINK[k]]);
  drawThoughts(t); drawMorphs(t); drawParticles(t); drawDim(t);
  pen.position.set(x, y, 0.02 + z);
  // Fingers move first, the hand follows: the barrel leans against the tip's motion
  dir.set(0.52 - (x - sx) * 0.22 - sx * 0.02, -0.5 - (y - sy) * 0.28, 0.78).normalize();
  body.quaternion.setFromUnitVectors(UP, dir);
  const c = camAt(t), [jx, jy] = jolt(t); c.x += jx; c.y += jy;
  camera.position.set(c.x, c.y - c.d * 0.16, c.d); camera.lookAt(c.x, c.y, 0);
  sun.target.position.set(x, y, 0); sun.position.set(x - 9, y + 13, 20); sun.target.updateMatrixWorld();
  renderer.render(scene, camera);
}
const go = (t) => renderAt(Math.max(0, Number(t) || 0));
window.addEventListener('hf-seek', (e) => go(e.detail.time));
window.__renderAt = go;
go(window.__hfThreeTime || 0);
