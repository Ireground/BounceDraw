'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), E = require('../src/engine'), M = require('../src/motion');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-')), f = n => path.join(dir, n), W = 320, H = 180, N = 24, ok = (...a) => console.log('ok  ', ...a);
const raw = async (file, fmt) => (await E.run(['-loglevel', 'error', '-i', file, '-map', '0:v:0', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', fmt, '-'], { binary: true })).stdout;
const pic = (i, bg) => { const b = new Uint8ClampedArray(W * H * 4); if (bg) for (let k = 0; k < b.length; k += 4) b.set(bg, k); for (let y = 60; y < 120; y++) for (let x = 20 + i * 8; x < 60 + i * 8; x++) b.set([240, 80, 40, 255], (y * W + x) * 4); return b; };
const close = (a, b, e, m) => a.forEach((v, i) => assert(Math.abs(v - b[i]) <= e, `${m}: ${a}, expected ${b}`));
(async () => {
  const make = async (o, bg, bleed) => { const x = new E.Export({ frames: N, w: W, h: H, rate: '30', ...o }); for (let i = 0; i < N; i++) { const p = pic(i, bg); await x.write(bleed ? M.bleed(p, W, H) : p); } return x.finish(); }, px = (r, i, x, y, c) => [...r.subarray((i * W * H + y * W + x) * c, (i * W * H + y * W + x) * c + c)];
  await make({ kind: 'png', out: f('50% off') }); const l = fs.readdirSync(f('50% off')); assert.equal(l.length, N); assert.equal(l[0], '50% off_0001.png'); { const r = await raw(path.join(f('50% off'), l[3]), 'rgba'); assert.deepEqual(px(r, 0, 60, 90, 4), [240, 80, 40, 255]); assert.equal(px(r, 0, 5, 5, 4)[3], 0); } ok('PNG sequence', 'transparent, exact colours');
  await make({ kind: 'mov', out: f('a.mov') }, null, true); { const i = await E.look(f('a.mov')), r = await raw(f('a.mov'), 'rgba'); assert.equal(i.codec, 'prores'); assert(i.alpha); assert.equal(r.length, W * H * 4 * N); for (const k of [0, 11, 23]) { close(px(r, k, 40 + k * 8, 90, 4), [240, 80, 40, 255], 4, 'mov ' + k); close(px(r, k, 21 + k * 8, 90, 4), [240, 80, 40, 255], 8, 'mov edge ' + k); assert(px(r, k, 10, 10, 4)[3] <= 1); } } ok('MOV', 'ProRes 4444, transparent, clean edges');
  await make({ kind: 'mp4', out: f('a.mp4') }, [20, 60, 90, 255]); { const r = await raw(f('a.mp4'), 'rgb24'); assert.equal(r.length, W * H * 3 * N); close(px(r, 7, 96, 90, 3), [240, 80, 40], 6, 'mp4'); close(px(r, 7, 5, 5, 3), [20, 60, 90], 4, 'mp4 back'); } ok('MP4 on a colour');
  for (const [rate, frames] of [['24', 24], ['30000/1001', 24], ['30000/1001', 60]]) { // a clip whose brightness is its frame number, with sound
    const c = f('clip.mp4'); await E.run(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=black:s=640x360:r=${rate}:d=1.6,format=yuv420p,geq=lum='40+N*4':cb=128:cr=128`, '-f', 'lavfi', '-i', 'sine=440:d=1.6', '-c:v', 'libx264', '-crf', '8', '-bf', '3', '-c:a', 'aac', c]);
    const cf = await E.clipFrames(c, rate, 1800, f('cache')), real = cf.frames.length, x = new E.Export({ kind: 'mp4', out: f('b.mp4'), rate, frames, clip: c, w: W, h: H }); for (let i = 0; i < frames; i++) await x.write(pic(Math.min(i, 30))); await x.finish();
    const r = await raw(f('b.mp4'), 'gray'), o = await E.look(f('b.mp4')); assert.equal(r.length, W * H * frames, 'frame count'); assert.equal(o.audio, 'aac'); assert(Math.abs(o.duration - frames / eval(rate)) < 0.05, 'length ' + o.duration);
    for (let i = 0; i < frames; i++) { const want = (40 + Math.min(i, real - 1) * 4 - 16) * 255 / 219, g = r[i * W * H + 5 * W + 5]; assert(Math.abs(g - want) < 3.5, `${rate}: frame ${i} is ${g}, expected ${want}`); }
    for (const i of [0, 10, Math.min(20, real - 1)]) { const j = await raw(cf.frames[i], 'gray'), want = (40 + i * 4 - 16) * 255 / 219; assert(Math.abs(j[3000] - want) < 4, `preview ${i}`); }
  } ok('MP4 on a clip', 'every frame in place, sound kept, last frame holds');
  fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { console.error('FAIL', e); process.exit(1); });
