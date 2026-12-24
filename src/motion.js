// BounceDraw's motion maths: bounce curves, pen lines and trimming. No drawing in here, so it can be tested on its own.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Motion = make(); })(this, function () {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;

  // ---------- bounce ----------
  // b = {on, k:[start, arrive, still], from, to, n, str, wave:'ball'|'spring'|'coin', speed, out:{on, k:[..]}, let:{on, gap}}
  const hopCache = {};
  /** a real ball: every hop is e times shorter in time and e² times lower than the one before */
  function hops(n) {
    if (hopCache[n]) return hopCache[n];
    const e = n < 2 ? 1 : clamp(Math.pow(0.05, 1 / (2 * (n - 1))), 0.5, 0.84), r = []; let sum = 0, t = 0;
    for (let i = 0; i < n; i++) sum += Math.pow(e, i);
    for (let i = 0; i < n; i++) { const d = Math.pow(e, i) / sum; r.push({ t, d, h: Math.pow(e, 2 * i) }); t += d; }
    return hopCache[n] = r;
  }
  const normCache = {};
  const swing = (u, n, k) => (1 - u) * Math.exp(-2.2 * u) * Math.sin(TAU * n * (u + k * u * u) / (1 + k));
  /** the wobble alone: u runs 0..1, the first peak is exactly 1, and both ends are exactly 0 */
  function wobble(b, u) {
    if (!(u > 0 && u < 1)) return 0;
    const n = Math.max(1, Math.round(b.n));
    if (b.wave === 'ball') { const l = hops(n); let i = n - 1; while (i && u < l[i].t) i--; const x = clamp((u - l[i].t) / l[i].d, 0, 1); return l[i].h * 4 * x * (1 - x); }
    const k = b.wave === 'coin' ? clamp(b.speed, 0, 100) / 100 * 4 : 0, key = n + '|' + k;
    if (!normCache[key]) { let m = 0; for (let i = 1; i <= 4000; i++) m = Math.max(m, swing(i / 4000, n, k)); normCache[key] = m; }
    return swing(u, n, k) / normCache[key];
  }
  const rise = x => x * (0.5 + 0.5 * x); // arrives with speed, so it runs straight into the first bounce
  /** size in % on frame f */
  function scaleAt(b, f) {
    if (!b || !b.on) return 100;
    const o = b.out;
    if (o && o.on && f >= o.k[0]) { // the same move, played backwards
      if (f >= o.k[2]) return 0;
      if (f < o.k[1]) return b.to * (1 + b.str / 100 * wobble(b, (o.k[1] - f) / (o.k[1] - o.k[0])));
      return b.to * rise((o.k[2] - f) / (o.k[2] - o.k[1]));
    }
    const [p, q, r] = b.k;
    if (f < p) return b.from;
    if (f < q) return b.from + (b.to - b.from) * rise((f - p) / (q - p));
    if (f < r) return Math.max(0, b.to * (1 + (b.from > b.to ? -1 : 1) * b.str / 100 * wobble(b, (f - q) / (r - q))));
    return b.to;
  }

  // ---------- draw ----------
  // d = {on, k:[start, done], smooth, arrow, rev, erase:{on, k:[start, gone]}}
  const ease = (x, s) => { x = clamp(x, 0, 1); return s ? x * x * (3 - 2 * x) : x; };
  /** which part of the line is visible on frame f: [from, to], both 0..1 along its length */
  function drawAt(d, f) {
    if (!d || !d.on) return [0, 1];
    const at = k => ease((f - k[0]) / Math.max(1, k[1] - k[0]), d.smooth);
    return [d.erase && d.erase.on ? at(d.erase.k) : 0, at(d.k)];
  }

  // ---------- follow and fade ----------
  // fo = {on, id, own, k:[leaves, arrives], from, to, smooth, turn}: from / to in % along the line. tip = how far the line itself has been drawn.
  const followAt = (fo, f, tip) => fo.own ? (fo.from + (fo.to - fo.from) * ease((f - fo.k[0]) / Math.max(1, fo.k[1] - fo.k[0]), fo.smooth)) / 100 : tip;
  /** place and direction on a line: the direction is taken over a short stretch, so corners turn softly */
  function ride(fl, u, back) { const L = len(fl), s = clamp(u, 0, 1) * L, r = Math.min(14, L / 4), p = pointAt(fl, s), a = pointAt(fl, Math.max(0, s - r)), b = pointAt(fl, Math.min(L, s + r)); return { x: p[0], y: p[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]) + (back ? Math.PI : 0) }; }
  /** 0..1 */
  function fadeAt(fa, f) { if (!fa) return 1; let v = 1; if (fa.in.on) v = clamp((f - fa.in.k[0]) / Math.max(1, fa.in.k[1] - fa.in.k[0]), 0, 1); if (fa.out.on) v = Math.min(v, 1 - clamp((f - fa.out.k[0]) / Math.max(1, fa.out.k[1] - fa.out.k[0]), 0, 1)); return v; }

  // ---------- wiggle ----------
  // w = {on, k:[starts] or [starts, full], o:[] or [starts to calm down, still], mode:'smooth'|'jitter', loop, seed, pos:{link, x:{f, a}, y:{f, a}}, rot:{f, a}, scale:{link, x, y}}
  // f = new places per second, a = how far at most. The same seed always gives the same wiggle, so the export is what you saw.
  const wigCache = new Map();
  /** random places between -1 and 1, each clearly away from the one before; n = how many until it repeats (0 = never) */
  function places(seed, ch, n, need) {
    const key = seed + '|' + ch + '|' + n; let t = wigCache.get(key);
    if (!t) { if (wigCache.size > 300) wigCache.clear(); t = { v: [0], s: (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(ch + 1, 0x85ebca6b)) >>> 0 }; wigCache.set(key, t); }
    const rnd = () => { let x = t.s = (t.s + 0x6d2b79f5) >>> 0; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296 * 2 - 1; };
    for (const m = n || need; t.v.length < m;) { const p = t.v[t.v.length - 1]; let q = rnd(); for (let i = 0; i < 12 && Math.abs(q - p) < 0.6; i++) q = rnd(); t.v.push(q); }
    return t.v;
  }
  /** one wiggling value, -1..1, t seconds after the start; T = seconds until it has to be back where it began (0 = no loop) */
  function wig(w, ch, freq, t, T) {
    if (!(freq > 0) || t < 0) return 0; const jit = w.mode === 'jitter', n = T > 0 ? Math.max(jit ? 1 : 2, Math.round(freq * T)) : 0, u = n ? (t / T * n) % n : t * freq, i = Math.floor(u + 1e-9);
    if (jit) return places(w.seed, ch, n ? n + 1 : 0, i + 2)[i + 1]; // place 0 is "at rest", so jumping starts at 1
    const v = places(w.seed, ch, n, i + 4), at = j => n ? v[((j % n) + n) % n] : v[Math.max(0, j)], x = clamp(u - i, 0, 1);
    const slope = j => { const a = at(j) - at(j - 1), b = at(j + 1) - at(j); return a * b > 0 ? 2 * a * b / (a + b) : 0; }; // flows through every place and never overshoots
    const p = at(i), q = at(i + 1), x2 = x * x, x3 = x2 * x; return p * (2 * x3 - 3 * x2 + 1) + slope(i) * (x3 - 2 * x2 + x) + q * (3 * x2 - 2 * x3) + slope(i + 1) * (x3 - x2);
  }
  /** how much of the wiggle there is, 0..1: nothing before it starts, perfectly still after the fade out */
  function wigEnv(w, f) { if (!w || !w.on || f < w.k[0]) return 0; let v = w.k.length > 1 ? ease((f - w.k[0]) / Math.max(1, w.k[1] - w.k[0]), true) : 1; if (w.o.length) v = Math.min(v, 1 - ease((f - w.o[0]) / Math.max(1, w.o[1] - w.o[0]), true)); return v; }
  const wigLoop = (w, fps, len) => w.loop ? Math.max(1, len - w.k[0]) / fps : 0;
  /** shift in pixels, turn in degrees, size as a factor. null = stands still */
  function wiggleAt(w, f, fps, len) {
    const e = wigEnv(w, f); if (!(e > 0)) return null; const t = (f - w.k[0]) / fps, T = wigLoop(w, fps, len), g = (ch, c) => c.a ? e * c.a * wig(w, ch, c.f, t, T) : 0, s = w.scale, sx = g(3, s.x);
    return { x: g(0, w.pos.x), y: g(1, w.pos.link ? w.pos.x : w.pos.y), r: g(2, w.rot), sx: Math.max(0, 1 + sx / 100), sy: Math.max(0, 1 + (s.link ? sx : g(4, s.y)) / 100) };
  }
  /** the line drawn in the timeline */
  function wigWave(w, f, fps, len) { const c = w.pos.x.a ? [0, w.pos.x] : !w.pos.link && w.pos.y.a ? [1, w.pos.y] : w.rot.a ? [2, w.rot] : w.scale.x.a ? [3, w.scale.x] : !w.scale.link && w.scale.y.a ? [4, w.scale.y] : null; return c ? wigEnv(w, f) * wig(w, c[0], c[1].f, (f - w.k[0]) / fps, wigLoop(w, fps, len)) : 0; }

  // ---------- lines ----------
  // a line is a list of points {x, y, ax, ay, bx, by, s}: a = handle before, b = handle after (both relative), s = smooth
  const node = (x, y, ax = 0, ay = 0, bx = 0, by = 0, s = false) => ({ x, y, ax, ay, bx, by, s });
  const K = 0.5522847498;
  function shape(l) { // centred on 0,0
    const w = l.w / 2, h = l.h / 2;
    if (l.type === 'ellipse') return { closed: true, pts: [node(0, -h, -w * K, 0, w * K, 0, true), node(w, 0, 0, -h * K, 0, h * K, true), node(0, h, w * K, 0, -w * K, 0, true), node(-w, 0, 0, h * K, 0, -h * K, true)] };
    if (l.type === 'rect') {
      const r = Math.min(w, h) * clamp(l.round || 0, 0, 100) / 100, c = r * (1 - K) - r; // handle length towards the corner
      if (r < 0.01) return { closed: true, pts: [node(-w, -h), node(w, -h), node(w, h), node(-w, h)] };
      return { closed: true, pts: [node(-w + r, -h, c, 0), node(w - r, -h, 0, 0, -c, 0), node(w, -h + r, 0, c), node(w, h - r, 0, 0, 0, -c), node(w - r, h, -c, 0), node(-w + r, h, 0, 0, c, 0), node(-w, h - r, 0, -c), node(-w, -h + r, 0, 0, 0, c)] };
    }
    const n = l.type === 'tri' ? 3 : Math.max(3, Math.round(l.sides || 6)), q = Array.from({ length: n }, (_, i) => [Math.sin(TAU * i / n), -Math.cos(TAU * i / n)]);
    const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { closed: true, pts: q.map(([x, y]) => node(((x - x0) / (x1 - x0) * 2 - 1) * w, ((y - y0) / (y1 - y0) * 2 - 1) * h)) };
  }
  const bez = (p, q, t) => { const m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t; return [a * p.x + b * (p.x + p.bx) + c * (q.x + q.ax) + d * q.x, a * p.y + b * (p.y + p.by) + c * (q.y + q.ay) + d * q.y]; };
  const straight = (p, q) => !p.bx && !p.by && !q.ax && !q.ay;
  const segs = (pts, closed) => { const r = []; for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) r.push([pts[i], pts[(i + 1) % pts.length], i]); return r; };
  /** the line as many tiny steps: [x, y, distance from the start, segment, t] */
  function flat(pts, closed) {
    const r = []; if (!pts.length) return r; let s = 0, px = pts[0].x, py = pts[0].y; r.push([px, py, 0, 0, 0]);
    for (const [p, q, i] of segs(pts, closed)) {
      const n = straight(p, q) ? 1 : clamp(Math.ceil((Math.hypot(p.bx, p.by) + Math.hypot(q.ax, q.ay) + Math.hypot(q.x - p.x, q.y - p.y)) / 6), 12, 300);
      for (let j = 1; j <= n; j++) { const [x, y] = bez(p, q, j / n); s += Math.hypot(x - px, y - py); r.push([x, y, s, i, j / n]); px = x; py = y; }
    }
    return r;
  }
  const len = fl => fl.length ? fl[fl.length - 1][2] : 0;
  function pointAt(fl, s) { // place at distance s
    if (!fl.length) return [0, 0]; if (s <= 0) return [fl[0][0], fl[0][1]]; let a = 0, b = fl.length - 1; if (s >= fl[b][2]) return [fl[b][0], fl[b][1]];
    while (b - a > 1) { const m = (a + b) >> 1; if (fl[m][2] <= s) a = m; else b = m; }
    const k = (s - fl[a][2]) / (fl[b][2] - fl[a][2] || 1); return [fl[a][0] + (fl[b][0] - fl[a][0]) * k, fl[a][1] + (fl[b][1] - fl[a][1]) * k];
  }
  function trim(fl, a, b) { // the piece between distances a and b
    if (b <= a || !fl.length) return []; const r = [pointAt(fl, a)]; for (const p of fl) if (p[2] > a && p[2] < b) r.push([p[0], p[1]]); r.push(pointAt(fl, b)); return r;
  }
  function near(fl, x, y) { // closest place on the line
    let best = { d: Infinity };
    for (let i = 1; i < fl.length; i++) { const p = fl[i - 1], q = fl[i], dx = q[0] - p[0], dy = q[1] - p[1], k = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(p[0] + dx * k - x, p[1] + dy * k - y); if (d < best.d) { const t0 = p[3] === q[3] ? p[4] : 0; best = { d, seg: q[3], t: t0 + (q[4] - t0) * k, x: p[0] + dx * k, y: p[1] + dy * k }; } }
    return best;
  }
  /** grab a line anywhere and bend it: the grabbed place follows the mouse exactly (p, q = copies of the two ends) */
  function bend(p, q, t, dx, dy) {
    p = { ...p }; q = { ...q }; t = clamp(t, 0.04, 0.96);
    if (straight(p, q)) { const ex = (q.x - p.x) / 3, ey = (q.y - p.y) / 3; p.bx = ex; p.by = ey; q.ax = -ex; q.ay = -ey; }
    const w = t <= 1 / 6 ? 0 : t <= 0.5 ? Math.pow((6 * t - 1) / 2, 3) / 2 : t <= 5 / 6 ? (1 - Math.pow((6 * (1 - t) - 1) / 2, 3)) / 2 + 0.5 : 1, m = 1 - t, u = (1 - w) / (3 * t * m * m), v = w / (3 * t * t * m);
    p.bx += u * dx; p.by += u * dy; q.ax += v * dx; q.ay += v * dy;
    for (const [o, a, b] of [[p, 'b', 'a'], [q, 'a', 'b']]) if (o.s) { const n = Math.hypot(o[a + 'x'], o[a + 'y']), old = Math.hypot(o[b + 'x'], o[b + 'y']); if (n && old) { o[b + 'x'] = -o[a + 'x'] / n * old; o[b + 'y'] = -o[a + 'y'] / n * old; } } // smooth points stay smooth
    return [p, q];
  }
  /** a new point on a segment, without changing the line */
  function split(p, q, t) {
    p = { ...p }; q = { ...q }; if (straight(p, q)) return [p, node(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t), q];
    const L = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], a = [p.x, p.y], b = [p.x + p.bx, p.y + p.by], c = [q.x + q.ax, q.y + q.ay], d = [q.x, q.y], ab = L(a, b), bc = L(b, c), cd = L(c, d), x = L(ab, bc), y = L(bc, cd), m = L(x, y);
    p.bx = ab[0] - a[0]; p.by = ab[1] - a[1]; q.ax = cd[0] - d[0]; q.ay = cd[1] - d[1];
    return [p, node(m[0], m[1], x[0] - m[0], x[1] - m[1], y[0] - m[0], y[1] - m[1], true), q];
  }
  const reverse = pts => pts.slice().reverse().map(p => ({ ...p, ax: p.bx, ay: p.by, bx: p.ax, by: p.ay }));
  function bounds(fl) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of fl) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return fl.length ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: 0, y1: 0 }; }

  /** gives see-through pixels the colour of their nearest neighbour, so video compression can't put dark edges around things */
  function bleed(px, w, h, r = 16) {
    const p = new Uint32Array(px.buffer, px.byteOffset, w * h), M = 0xffffff, rows = []; // little endian: alpha is the top byte
    for (let y = 0; y < h; y++) {
      let i = y * w, any = false; for (let k = i, e = i + w; k < e; k++) if (p[k] >>> 24) { any = true; break; } if (!any) continue; rows.push(y);
      for (let x = 0, c = 0, left = 0; x < w; x++) { const v = p[i + x]; if (v >>> 24) { c = v & M; left = r; } else if (left > 0) { p[i + x] = c; left--; } }
      for (let x = w - 1, c = 0, left = 0; x >= 0; x--) { const v = p[i + x]; if (v >>> 24) { c = v & M; left = r; } else if (left > 0) { if (!v) p[i + x] = c; left--; } }
    }
    if (!rows.length) return px;
    const has = new Uint8Array(h); for (const y of rows) has[y] = 1;
    for (const [a, b, s] of [[0, h, 1], [h - 1, -1, -1]]) { let left = 0; for (let y = a; y !== b; y += s) { if (has[y]) { left = r; if (y - s < 0 || y - s >= h) continue; } else if (left > 0) left--; else continue; const i = y * w, o = i - s * w; if (o < 0 || o >= w * h) continue; if (!has[y] || y !== a) for (let x = 0; x < w; x++) if (!p[i + x]) p[i + x] = p[o + x] & M; } }
    return px;
  }
  return { clamp, wobble, hops, scaleAt, drawAt, followAt, ride, fadeAt, wig, wigEnv, wiggleAt, wigWave, shape, node, flat, len, pointAt, trim, near, bend, split, reverse, bounds, segs, bez, straight, bleed };
});
