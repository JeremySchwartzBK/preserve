// A section background with Squarespace's film grain is drawn the way the live effect draws it: the clean picture under
// fresh per-pixel grain every frame, at the live strength (Field Theory's hero, Jeremy's review 2026-11-30: our overlay
// of a few blurred noise tiles was softer and weaker). Usage: node test-grain-section.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { GRAIN_SCRIPT } from './build.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
const pic = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 260; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 400, 0); g.addColorStop(0, '#aaa'); g.addColorStop(1, '#ccc'); x.fillStyle = g; x.fillRect(0, 0, 400, 260); return c.toDataURL(); });
await p.setContent(`<style>body{margin:0}.section-background{position:relative;width:800px;height:400px;overflow:hidden}.section-background>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:10% 80%}.background-fx-canvas{position:absolute;inset:0}</style>
<section><div class="section-background"><img class="background-image-fx" src="${pic}"><div class="background-fx-canvas"><img data-pv-fx="film-grain" src="${pic}" style="position:absolute;left:0;top:0;width:100%;height:100%"></div></div></section>${GRAIN_SCRIPT}`);
await p.waitForTimeout(800);
const r = await p.evaluate(() => { const c = document.querySelector('canvas[data-pv-grain2]'), im = document.querySelector('img[data-pv-fx]'); return { canvas: !!c, w: c && c.getBoundingClientRect().width, hidden: getComputedStyle(im).visibility, overlay: !!document.querySelector('img[data-pv-fx] + div') }; });
assert.deepEqual([r.canvas, r.w, r.hidden, r.overlay], [true, 800, 'hidden', false], 'our grain canvas covers the section and replaces the saved frame: ' + JSON.stringify(r));
const a = await p.screenshot({ clip: { x: 100, y: 100, width: 200, height: 100 } }); await p.waitForTimeout(200);
const c2 = await p.screenshot({ clip: { x: 100, y: 100, width: 200, height: 100 } });
assert.ok(!a.equals(c2), 'the grain moves');
const stats = await p.evaluate(async (u) => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 200; c.height = 100; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 200, 100).data; let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; n++; } const m = s / n; for (let i = 0; i < d.length; i += 4) s2 += (d[i] - m) ** 2; return { mean: m, sd: Math.sqrt(s2 / n) }; }, 'data:image/png;base64,' + a.toString('base64'));
assert.ok(stats.mean > 150 && stats.mean < 210, 'brightness stays the picture\'s: ' + JSON.stringify(stats));
assert.ok(stats.sd > 8 && stats.sd < 40, 'grain at the live strength: ' + JSON.stringify(stats));
// The viewer serves copies in a sandbox (opaque origin): the picture must be fetched for WebGL with CORS, and when it
// can't be (no CORS header), the old overlay grain takes over rather than leaving a still frame.
const png = Buffer.from(pic.split(',')[1], 'base64');
for (const [cors, want] of [[true, 'canvas'], [false, 'overlay']]) {
  const q = await b.newPage({ viewport: { width: 800, height: 600 } });
  // (Playwright answers CORS itself for fulfilled requests, so "no CORS" is a refused CORS request.)
  await q.route('http://site.test/**', (rt) => rt.request().url().endsWith('.png')
    ? (!cors && rt.request().headers().origin ? rt.abort() : rt.fulfill({ body: png, contentType: 'image/png', headers: cors ? { 'access-control-allow-origin': '*' } : {} }))
    : rt.fulfill({ contentType: 'text/html', headers: { 'content-security-policy': 'sandbox allow-scripts' }, body: `<style>body{margin:0}.section-background{position:relative;width:800px;height:400px}.section-background>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}</style>
<section><div class="section-background"><img class="background-image-fx" src="/p.png"><div class="background-fx-canvas"><img data-pv-fx="film-grain" src="/p.png" style="position:absolute;left:0;top:0;width:100%;height:100%"></div></div></section>${GRAIN_SCRIPT}` }));
  await q.goto('http://site.test/'); await q.waitForTimeout(800);
  const s = await q.evaluate(() => ({ o: self.origin, canvas: !!document.querySelector('canvas[data-pv-grain2]'), overlay: !!document.querySelector('img[data-pv-fx] + div') }));
  assert.equal(s.o, 'null', 'page is sandboxed');
  assert.equal(s.canvas ? 'canvas' : s.overlay ? 'overlay' : 'none', want, 'sandboxed page, cors=' + cors + ': ' + JSON.stringify(s));
  await q.close();
}
await b.close();
console.log('grain section: ok ' + JSON.stringify(stats));
process.exit(0);
