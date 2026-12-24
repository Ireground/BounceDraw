// Draws the animation. The preview and the export both use exactly this code.
'use strict';
const Render = (() => {
  const M = Motion, W = 1920, H = 1080, clamp = M.clamp; let onReady = () => {};

  // ---------- fonts: every installed face is loaded by its exact name, so Light, Black, Condensed… all work ----------
  const faces = new Map(); let rev = 0, faceN = 0;
  const parse = s => `${/italic|oblique/i.test(s) ? 'italic ' : ''}${/thin|hairline/i.test(s) ? 100 : /extra ?light|ultra ?light/i.test(s) ? 200 : /light/i.test(s) ? 300 : /medium/i.test(s) ? 500 : /semi ?bold|demi/i.test(s) ? 600 : /extra ?bold|ultra ?bold/i.test(s) ? 800 : /black|heavy/i.test(s) ? 900 : /bold/i.test(s) ? 700 : 400}`;
  function face(f) {
    const key = f.ps || f.family + f.style; let x = faces.get(key);
    if (!x) {
      x = { alias: 'bd' + ++faceN, ok: false }; faces.set(key, x); const q = s => String(s).replace(/["\\]/g, '\\$&');
      x.done = f.ps ? new FontFace(x.alias, `local("${q(f.ps)}"), local("${q(f.full || f.ps)}")`).load().then(ff => { document.fonts.add(ff); x.ok = true; rev++; texts.clear(); onReady(); }, () => {}) : Promise.resolve();
    }
    return x;
  }
  const fontCss = (l, size = l.size) => { const x = face(l.font); return x.ok ? `${size}px "${x.alias}"` : `${parse(l.font.style || '')} ${size}px "${String(l.font.family).replace(/"/g, '')}", "Segoe UI", sans-serif`; };
  const fontsReady = layers => Promise.all(layers.filter(l => l.type === 'text').map(l => face(l.font).done));

  // ---------- text ----------
  const mc = document.createElement('canvas').getContext('2d'), texts = new Map(), seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const JOINED = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff\ufb1d-\ufefc]/; // scripts whose letters lean on each other stay in one piece
  function layout(l) {
    const key = JSON.stringify([l.text, l.font, l.size, l.space, l.align, rev]), old = texts.get(l.id); if (old && old.key === key) return old;
    const c = mc; c.font = fontCss(l); c.letterSpacing = (l.space / 100 * l.size).toFixed(2) + 'px'; const m = c.measureText('Hg'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent, lh = (up + down) * 1.0, gap = l.space / 100 * l.size;
    const lines = l.text.split('\n').map(s => ({ s, w: Math.max(0, c.measureText(s).width - (s ? gap : 0)) })), w = Math.max(l.size * 0.3, ...lines.map(x => x.w)), h = lh * lines.length, units = [];
    lines.forEach((x, i) => {
      x.x = l.align === 'left' ? -w / 2 : l.align === 'right' ? w / 2 - x.w : -x.w / 2; x.y = -h / 2 + lh * i + up; const cy = x.y - l.size * 0.35;
      if (JOINED.test(x.s)) { units.push({ s: x.s, x: x.x, y: x.y, cx: x.x + x.w / 2, cy }); return; }
      let pre = ''; for (const { segment: g } of seg.segment(x.s)) { const both = c.measureText(pre + g).width, a = both - c.measureText(g).width; pre += g; if (g.trim()) units.push({ s: g, x: x.x + a, y: x.y, cx: x.x + (a + both - gap) / 2, cy }); }
    });
    const r = { key, lines, units, w, h, css: c.font, sp: c.letterSpacing }; texts.set(l.id, r); return r;
  }
  // how long is the longest outline inside a letter? Found by drawing it with ever longer strokes until nothing is missing.
  const outlines = new Map(), oc = document.createElement('canvas'); oc.width = oc.height = 170; const ox = oc.getContext('2d', { willReadFrequently: true });
  function outline(l) {
    let m = 1; for (const ch of new Set([...l.text.replace(/\s/g, '')])) {
      const k = face(l.font).alias + face(l.font).ok + ch; let v = outlines.get(k);
      if (v == null) {
        ox.font = fontCss(l, 90); ox.lineWidth = 2; ox.lineJoin = 'round'; const ink = d => { ox.clearRect(0, 0, 170, 170); ox.setLineDash(d ? [d, 1e6] : []); ox.strokeText(ch, 30, 120); const p = ox.getImageData(0, 0, 170, 170).data; let n = 0; for (let i = 3; i < p.length; i += 4) n += p[i]; return n; };
        const all = ink(0); let a = 0, b = 2400; if (!all) b = 0; else while (b - a > 5) { const q = (a + b) / 2; if (ink(q) >= all * 0.997) b = q; else a = q; } v = b / 90; outlines.set(k, v);
      }
      m = Math.max(m, v);
    }
    return m * l.size;
  }

  // ---------- lines and shapes ----------
  const lines = new Map();
  function line(l) {
    const key = l.type === 'path' ? JSON.stringify([l.pts, l.closed]) : [l.type, l.w, l.h, l.round, l.sides].join(), old = lines.get(l.id); if (old && old.key === key) return old;
    const s = l.type === 'path' ? { pts: l.pts, closed: l.closed } : M.shape(l), p = new Path2D(); s.pts.forEach((q, i) => { if (!i) p.moveTo(q.x, q.y); }); for (const [a, b] of M.segs(s.pts, s.closed)) M.straight(a, b) ? p.lineTo(b.x, b.y) : p.bezierCurveTo(a.x + a.bx, a.y + a.by, b.x + b.ax, b.y + b.ay, b.x, b.y); if (s.closed) p.closePath();
    const fl = M.flat(s.pts, s.closed), r = { key, ...s, path: p, fl, len: M.len(fl), box: M.bounds(fl) }; lines.set(l.id, r); return r;
  }
  function box(l) { // at rest, around the layer's own centre
    if (l.type === 'text') { const t = layout(l); return { x0: -t.w / 2, y0: -t.h / 2, x1: t.w / 2, y1: t.h / 2 }; }
    if (l.type === 'path') return line(l).box; return { x0: -l.w / 2, y0: -l.h / 2, x1: l.w / 2, y1: l.h / 2 };
  }
  const rest = l => l.bounce.on ? l.bounce.to / 100 : 1;

  // ---------- one layer ----------
  const pics = new Map(); // id -> {img, w, h} | {missing}
  function text(c, l, u, a, p, fillA) {
    const t = layout(l), it = u ? [u] : t.lines, draw = a > 0 || p < 1; c.font = t.css; c.letterSpacing = t.sp; c.textBaseline = 'alphabetic';
    if (l.sw > 0 && p > a) {
      c.strokeStyle = l.stroke; c.lineWidth = l.sw * 2; c.lineJoin = 'round'; c.lineCap = 'butt';
      if (draw) { const L = outline(l) + 2; c.setLineDash([Math.max(0.01, (p - a) * L), 1e6]); c.lineDashOffset = -a * L; }
      for (const x of it) c.strokeText(x.s, x.x, x.y); c.setLineDash([]); c.lineDashOffset = 0;
    }
    if (l.fillOn && fillA > 0) { const g = c.globalAlpha; c.globalAlpha = g * fillA; c.fillStyle = l.fill; for (const x of it) c.fillText(x.s, x.x, x.y); c.globalAlpha = g; }
    c.letterSpacing = '0px';
  }
  function stroke(c, l, a, p, fillA) {
    const q = line(l); if (l.fillOn && fillA > 0 && (q.closed || l.type !== 'path')) { const g = c.globalAlpha; c.globalAlpha = g * fillA; c.fillStyle = l.fill; c.fill(q.path); c.globalAlpha = g; }
    if (!(l.sw > 0) || p <= a) return; const round = l.cap !== 'butt'; c.strokeStyle = c.fillStyle = l.stroke; c.lineWidth = l.sw; c.lineCap = round ? 'round' : 'butt'; c.lineJoin = round ? 'round' : 'miter'; c.miterLimit = 6;
    const arrow = l.type === 'path' && l.arrow && !q.closed; if (l.dash) { c.setLineDash([l.sw * (round ? 1.6 : 2.4), l.sw * (round ? 2.4 : 1.6)]); c.lineDashOffset = a * q.len; }
    if (a <= 0 && p >= 1 && !arrow) c.stroke(q.path);
    else {
      const s = a * q.len, e = p * q.len, full = Math.max(16, l.sw * 3.6), h = arrow ? full * Math.min(1, (e - s) / full) : 0, pts = M.trim(q.fl, s, e - h * 0.75);
      if (pts.length) { c.beginPath(); pts.forEach((z, i) => i ? c.lineTo(z[0], z[1]) : c.moveTo(z[0], z[1])); c.stroke(); }
      c.setLineDash([]);
      if (h > 0.5) { const t = M.pointAt(q.fl, e), b = M.pointAt(q.fl, e - h), d = Math.atan2(t[1] - b[1], t[0] - b[0]), k = h * 0.52; c.save(); c.translate(t[0], t[1]); c.rotate(d); c.beginPath(); c.moveTo(0, 0); c.lineTo(-h, -k); c.lineTo(-h, k); c.closePath(); c.lineJoin = round ? 'round' : 'miter'; c.lineWidth = round ? h * 0.12 : 0.01; c.fill(); if (round) c.stroke(); c.restore(); }
    }
    c.setLineDash([]); c.lineDashOffset = 0;
  }
  let find = () => null; // id -> layer
  /** the line a layer follows, if it does */
  const rail = l => { const fo = l.follow, p = fo && fo.on ? find(fo.id) : null; return p && p.type !== 'text' && p.type !== 'image' && !(p.follow && p.follow.on) ? p : null; };
  let time = () => ({ fps: 30, len: 90 }); const HOME = { x: 0, y: 0, r: 0, sx: 1, sy: 1 }, wiggle = (l, f) => { if (!l.wiggle || !l.wiggle.on) return HOME; const t = time(); return M.wiggleAt(l.wiggle, f, t.fps, t.len) || HOME; };
  /** live = with the line's own wiggle. The handles you edit with never wiggle. */
  function onRail(p, u, f, back, live) { const w = live ? wiggle(p, f) : HOME, s = (M.scaleAt(p.bounce, f) || rest(p) * 100) / 100, q = M.ride(line(p).fl, u, back), r = p.rot + w.r * Math.PI / 180, c = Math.cos(r), n = Math.sin(r), x = q.x * s * w.sx, y = q.y * s * w.sy; return { x: p.x + w.x + x * c - y * n, y: p.y + w.y + x * n + y * c, a: q.a + r }; }
  /** where a layer is on frame f */
  function pose(l, f, live) { const p = rail(l); if (!p) return { x: l.x, y: l.y, rot: l.rot, a: 0 }; const fo = l.follow, q = onRail(p, M.followAt(fo, f, M.drawAt(p.draw, f)[1]), f, fo.own && fo.to < fo.from, live), a = fo.turn ? q.a : 0; return { x: q.x, y: q.y, rot: l.rot + a, a }; }
  function body(c, l, f, still) {
    const [a, p] = still || l.type === 'image' ? [0, 1] : M.drawAt(l.draw, f), fillA = !still && l.draw.on ? clamp((p - 0.75) / 0.25, 0, 1) * (1 - clamp(a / 0.25, 0, 1)) : 1;
    const b = l.bounce, paint = u => { if (l.type === 'text') text(c, l, u, a, p, fillA); else if (l.type === 'image') { const q = pics.get(l.id); if (q && q.img) c.drawImage(q.img, -l.w / 2, -l.h / 2, l.w, l.h); } else stroke(c, l, a, p, fillA); };
    const q = still === 'thumb' ? { x: 0, y: 0, rot: 0 } : pose(l, f, !still), g = still ? HOME : wiggle(l, f); c.translate(q.x + g.x, q.y + g.y); c.rotate(q.rot + g.r * Math.PI / 180); if (!(g.sx > 0 && g.sy > 0)) return; if (g.sx !== 1 || g.sy !== 1) c.scale(g.sx, g.sy);
    if (!still && l.type === 'text' && b.on && b.let.on) { const r = rest(l); layout(l).units.forEach((u, i) => { const s = M.scaleAt(b, f - i * b.let.gap) / 100; if (s <= 0) return; c.save(); c.translate(u.cx * r, u.cy * r); c.scale(s, s); c.translate(-u.cx, -u.cy); paint(u); c.restore(); }); }
    else { const s = still ? rest(l) : M.scaleAt(b, f) / 100; if (s <= 0) return; c.scale(s, s); paint(null); }
  }
  let tmp = null;
  function layer(c, l, f, still) {
    if (!l.on && !still) return;
    const op = l.op / 100 * M.fadeAt(l.fade, f); if (op <= 0 && !still) return;
    if (op >= 1 || still) { c.save(); body(c, l, f, still); c.restore(); return; }
    const w = c.canvas.width, h = c.canvas.height; if (!tmp) tmp = document.createElement('canvas').getContext('2d'); if (tmp.canvas.width !== w || tmp.canvas.height !== h) { tmp.canvas.width = w; tmp.canvas.height = h; } // see-through as one piece
    tmp.setTransform(1, 0, 0, 1, 0, 0); tmp.clearRect(0, 0, w, h); tmp.setTransform(c.getTransform()); tmp.save(); body(tmp, l, f); tmp.restore(); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = op; c.drawImage(tmp.canvas, 0, 0); c.restore();
  }

  // ---------- background ----------
  let back = { img: null, frames: null, cache: new Map(), last: null, id: 0 };
  function setBack(o) { for (const x of back.cache.values()) if (x.close) x.close(); back = { img: null, frames: null, cache: new Map(), last: null, ...o }; }
  async function grab(b, i) {
    if (b.cache.has(i)) return; b.cache.set(i, {}); let im = null; try { im = await createImageBitmap(await (await fetch(b.frames[i])).blob()); } catch (_) {}
    if (b !== back || !im) { if (im) im.close(); return; } b.cache.set(i, im); if (b.cache.size > 60) for (const [k, x] of b.cache) { if (b.cache.size <= 50) break; if (x.close && (k < b.want - 6 || k > b.want + 20)) { if (b.last === x) b.last = null; x.close(); b.cache.delete(k); } } if (i === b.want) onReady();
  }
  function ahead(f, n = 14) { const b = back; if (!b.frames) return; b.want = clamp(f, 0, b.frames.length - 1); for (let i = b.want; i <= Math.min(b.frames.length - 1, b.want + n); i++) grab(b, i); }
  function drawBack(c, f) {
    let im = back.img; if (back.frames) { ahead(f); const x = back.cache.get(back.want); if (x && x.close) back.last = x; im = back.last; } if (!im) return;
    const k = Math.min(W / im.width, H / im.height); c.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k);
  }
  const forget = id => { texts.delete(id); lines.delete(id); };
  return { W, H, pose, rail, onRail, lookup: f => { find = f; }, timing: f => { time = f; }, wiggle, layer, layout, line, box, rest, pics, setBack, drawBack, ahead, face, fontCss, parse, fontsReady, forget, ready: f => { onReady = f; } };
})();
