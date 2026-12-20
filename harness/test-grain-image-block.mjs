// A picture in an image block with Squarespace's film grain is drawn the way the live effect draws it, from the
// block's own settings, like a section background: our laid-over noise was about a third as strong as live there, so a
// template's grainy photographs came out smooth (spot check 4, 2026-12-19). The drawing stands exactly over the
// picture and leaves its see-through parts see-through. A background photographed twice (the still the site keeps
// off screen and the live one beside it) gets one drawing. Usage: node test-grain-image-block.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { GRAIN_SCRIPT } from './build.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
// Left half grey, right half see-through.
const pic = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, 200, 300); return c.toDataURL('image/png'); });
const block = (set) => `<style>body{margin:0;background:rgb(200,30,30)}.wrap{position:relative;margin:40px 0 0 60px;width:400px;height:300px;overflow:hidden}.wrap img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 50%;border-radius:12px}</style>
<div class="wrap"><img data-pv-fx="film-grain" data-pv-grainmask="1" data-pv-grain='${JSON.stringify(set)}' src="${pic}"></div>${GRAIN_SCRIPT}`;
const stats = (u) => p.evaluate(async (u) => { const im = new Image(); im.src = 'data:image/png;base64,' + u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; n++; } const m = s / n; let v = 0; for (let i = 0; i < d.length; i += 4) v += (d[i] - m) ** 2; return { mean: +m.toFixed(1), sd: +Math.sqrt(v / n).toFixed(1), r: d[0], g: d[1], b: d[2] }; }, u.toString('base64'));
const grey = { x: 80, y: 80, width: 160, height: 200 }, clear = { x: 300, y: 80, width: 120, height: 200 };

await p.setContent(block({ i: 50, sh: 0, v: 100 })); await p.waitForTimeout(800);
const r = await p.evaluate(() => { const c = document.querySelector('canvas[data-pv-grain2]'), im = document.querySelector('img[data-pv-fx]'); const q = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); }; return { canvas: !!c, over: !!c && q(c) === q(im), hidden: getComputedStyle(im).visibility, overlay: !!document.querySelector('img[data-pv-fx] ~ div'), radius: c && c.style.borderRadius }; });
assert.deepEqual([r.canvas, r.over, r.hidden, r.overlay, r.radius], [true, true, 'hidden', false, '12px'], 'the drawing stands exactly over the picture and replaces the laid-over noise: ' + JSON.stringify(r));
const a1 = await p.screenshot({ clip: grey }); await p.waitForTimeout(200); const a2 = await p.screenshot({ clip: grey });
assert.ok(!a1.equals(a2), 'the grain moves');
const sg = await stats(a2);
assert.ok(sg.mean > 150 && sg.mean < 200, 'brightness stays the picture\'s: ' + JSON.stringify(sg));
assert.ok(sg.sd > 8 && sg.sd < 40, 'grain at the live strength: ' + JSON.stringify(sg));
const sc = await stats(await p.screenshot({ clip: clear }));
assert.deepEqual([sc.r, sc.g, sc.b, sc.sd], [200, 30, 30, 0], 'the picture\'s see-through part stays see-through, with no grain: ' + JSON.stringify(sc));

// A stronger setting gives stronger grain; speed 0 stands still.
await p.setContent(block({ i: 100, sh: 0, v: 0 })); await p.waitForTimeout(800);
const b1 = await p.screenshot({ clip: grey }); await p.waitForTimeout(300); const b2 = await p.screenshot({ clip: grey });
const sb = await stats(b2);
assert.ok(sb.sd > sg.sd * 1.5, 'intensity 100 is stronger than 50: ' + JSON.stringify([sg, sb]));
assert.ok(b1.equals(b2), 'speed 0: the grain stands still');

// A section background photographed twice: one drawing, both photographs out of sight.
await p.setContent(`<style>body{margin:0}.section-background{position:relative;width:800px;height:400px;overflow:hidden}.section-background>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.background-fx-canvas{position:absolute;inset:0}</style>
<section><div class="section-background"><img class="background-image-fx" src="${pic}"><div class="background-fx-canvas"><img data-pv-fx="film-grain" src="${pic}" style="position:absolute;left:0;top:0;width:100%;height:100%"><img data-pv-fx="film-grain" src="${pic}" style="position:absolute;left:0;top:0;width:100%;height:100%"></div></div></section>${GRAIN_SCRIPT}`);
await p.waitForTimeout(800);
const t = await p.evaluate(() => ({ canvases: document.querySelectorAll('canvas[data-pv-grain2]').length, hidden: [...document.querySelectorAll('img[data-pv-fx]')].map((e) => getComputedStyle(e).visibility).join(), overlays: document.querySelectorAll('.background-fx-canvas > div').length }));
assert.deepEqual(t, { canvases: 1, hidden: 'hidden,hidden', overlays: 0 }, 'one drawing for a background photographed twice: ' + JSON.stringify(t));
await b.close();
console.log('grain image block: ok ' + JSON.stringify({ sg, sb }));
process.exit(0);
