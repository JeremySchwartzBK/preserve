// Squarespace's liquid image effect as its settings work live (build.mjs LIQUID_SCRIPT, q: 1 from capture.mjs): low
// smoothness gives a few soft lenses wandering over the picture, full smoothness a broad swell (Xanadu's hero, smoothness
// 38, vs its photos below, 100; Jeremy 2026-11-30: "a point that's moving around, rather than overall undulation").
// And film grain on an image block is laid over the picture's drawn parts only (GRAIN_SCRIPT, data-pv-grainmask).
// Usage: node test-liquid-lens.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { LIQUID_SCRIPT, GRAIN_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvll-'));
const browser = await launch();
{
  const p = await browser.newPage();
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 1200; const g = c.getContext('2d'); for (let x = 0; x < 1200; x += 40) for (let y = 0; y < 1200; y += 40) { g.fillStyle = ((x + y) / 40) % 2 ? '#111' : '#eee'; g.fillRect(x, y, 40, 40); } return c.toDataURL('image/png').split(',')[1]; });
  fs.writeFileSync(path.join(dir, 'p.png'), Buffer.from(png, 'base64'));
  await p.close();
}
const page = (sm) => `<!doctype html><html><body style="margin:0"><div style="position:relative;width:600px;height:600px"><img id="im" src="p.png" data-pv-liquid="${JSON.stringify({ q: 1, i: 9, s: 2, r: 270, v: 50, m: 5, sh: 8, sm, sd: 5, fx: 0.5, fy: 0.5 }).replace(/"/g, '&quot;')}" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover"></div>${LIQUID_SCRIPT}</body></html>`;
fs.writeFileSync(path.join(dir, 'lens.html'), page(38));
fs.writeFileSync(path.join(dir, 'swell.html'), page(100));
fs.writeFileSync(path.join(dir, 'grain.html'), `<!doctype html><html><body style="margin:0;background:#888"><div style="position:relative;width:600px;height:300px"><img id="im" src="p.png" data-pv-fx="film-grain" data-pv-grainmask="1" style="display:block;width:600px;height:300px;object-fit:contain"></div>${GRAIN_SCRIPT}</body></html>`);
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.png') ? 'image/png' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/`;
// The share of the picture that moved over three seconds.
const moved = async (file) => {
  const ctx = await browser.newContext({ viewport: { width: 600, height: 600 } }); const p = await ctx.newPage();
  await p.goto(url + file); await p.waitForTimeout(1200);
  const a = await sharp(await p.screenshot()).greyscale().raw().toBuffer(); await p.waitForTimeout(3000);
  const b = await sharp(await p.screenshot()).greyscale().raw().toBuffer(); await ctx.close();
  let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 40) n++;
  return n / a.length;
};
try {
  const lens = await moved('lens.html'), swell = await moved('swell.html');
  assert.ok(lens > 0.002, `low smoothness: the picture still moves (${lens})`);
  assert.ok(lens < 0.3 && swell > lens * 1.5, `low smoothness moves a few spots, full smoothness much more of the picture (lens ${lens.toFixed(3)}, swell ${swell.toFixed(3)})`);
  const ctx = await browser.newContext({ viewport: { width: 600, height: 300 } }); const p = await ctx.newPage();
  await p.goto(url + 'grain.html'); await p.waitForTimeout(800);
  const g = await p.evaluate(() => { const d = document.querySelector('#im').nextElementSibling, cs = getComputedStyle(d); return { m: cs.maskImage || cs.webkitMaskImage, s: cs.maskSize || cs.webkitMaskSize }; });
  await ctx.close();
  assert.ok(/p\.png/.test(g.m) && g.s === 'contain', `grain masked to the picture as it is laid out: ${JSON.stringify(g)}`);
  console.log(`liquid lens: ok (lens ${lens.toFixed(3)}, swell ${swell.toFixed(3)}); grain mask: ok`);
} finally { srv.close(); await browser.close(); }
