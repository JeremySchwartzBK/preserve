// A film that plays as the visitor scrolls: a drawing pinned to the window inside a tall part of the page, showing
// another picture for every place along it. It stands still while the page does, so it was saved as one still and the
// copy showed that picture all the way down (mobilitylab.ch's map hero, Webflow held-back set, 2026-12-26). The
// capture takes the page through the tall part in even steps and puts the pictures together as a film
// (capture.mjs scrollFilms); the copy shows the picture for the place the page is scrolled to (build.mjs SFILM_SCRIPT).
// A drawing that does not follow the scroll is left as it was. Needs ffmpeg (as the runner has); without it the
// recorder leaves everything alone and this test only checks that.
// Usage: node test-scroll-film.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch } from './lib.mjs';
import { canvasStills, scrollFilms } from './capture.mjs';
import { SFILM_SCRIPT } from './build.mjs';

// A white bar on dark blue whose place across the drawing is how far the page is along the tall part; and a drawing
// further down that never changes.
const PAGE = `<!doctype html><html><body style="margin:0;background:#fff"><div style="height:300px"></div>
<div id="track" style="height:2700px"><div style="position:sticky;top:0;height:100vh;overflow:hidden"><canvas id="a" width="800" height="450" style="width:100%;height:100%"></canvas></div></div>
<div style="height:500px"></div><canvas id="b" width="400" height="300" style="width:400px;height:300px"></canvas><div style="height:900px"></div>
<script>var a=document.getElementById('a').getContext('2d'),T=document.getElementById('track');
function draw(){var r=T.getBoundingClientRect(),p=Math.min(1,Math.max(0,-r.top/(r.height-innerHeight)));a.fillStyle='#124';a.fillRect(0,0,800,450);a.fillStyle='#fff';a.fillRect(p*700,0,100,450)}
addEventListener('scroll',draw);draw();var b=document.getElementById('b').getContext('2d');b.fillStyle='#c33';b.fillRect(0,0,400,300);b.fillStyle='#fff';b.fillRect(50,50,100,100)</script></body></html>`;
let hasFfmpeg = true; try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { hasFfmpeg = false; }
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsf-'));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.setContent(PAGE); await page.waitForTimeout(300);
  const info = {}; await canvasStills(page, out, 'desktop', info);
  const r = await scrollFilms(page, out, 'desktop');
  if (!hasFfmpeg) { assert.equal(r.kept, 0); assert.equal(await page.evaluate(() => document.querySelectorAll('[data-preserve-sfilm],[data-pv-sfilm-a]').length), 0); console.log('ok: without ffmpeg a scroll film is left as a still (the rest of this test needs ffmpeg)'); }
  else {
    assert.equal(r.kept, 1, JSON.stringify(r));
    assert.ok(r.left.some((l) => /pinned|follow/.test(l.why)), 'the drawing that does not follow the scroll is left: ' + JSON.stringify(r.left));
    const m = await page.evaluate(() => ({ a: document.getElementById('a').getAttribute('data-preserve-sfilm'), film: document.getElementById('a').getAttribute('data-preserve-film'), track: document.getElementById('track').getAttribute('data-pv-sfilm-a'), b: document.getElementById('b').getAttribute('data-preserve-sfilm'), y: scrollY }));
    const c = JSON.parse(m.a); assert.ok(c.n >= 16 && c.n <= 61 && c.a === m.track && m.film && !m.b, JSON.stringify(m));
    assert.equal(m.y, 0, 'the page is back where it was');
    for (const ext of ['webm', 'mp4']) assert.ok(fs.statSync(path.join(out, 'stills', m.film.replace(/\.webm$/, '.' + ext))).size > 2000, ext + ' written');
    // The copy: the film in the drawing's place (as export-static.mjs writes it), set by the scroll, never playing.
    const html = PAGE.replace(/<canvas id="a"[^>]*><\/canvas>/, `<video id="a" muted playsinline preload="auto" style="width:100%;height:100%;object-fit:fill" data-pv-sfilm='${m.a}'><source src="stills/${m.film}" type="video/webm"></video>`)
      .replace('<div id="track"', `<div id="track" data-pv-sfilm-a="${c.a}"`).replace(/<script>[\s\S]*<\/script>/, SFILM_SCRIPT);
    fs.writeFileSync(path.join(out, 'copy.html'), html);
    const copy = await browser.newPage({ viewport: { width: 900, height: 600 } });
    // Served over http so the test may read the film's picture back.
    const srv = http.createServer((q, s2) => { const f = path.join(out, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { s2.writeHead(404); return s2.end(); }
      const buf = fs.readFileSync(f), rg = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), ty = f.endsWith('.html') ? 'text/html' : f.endsWith('.webm') ? 'video/webm' : 'video/mp4';
      if (rg) { const a0 = +rg[1], b0 = rg[2] ? +rg[2] : buf.length - 1; s2.writeHead(206, { 'content-type': ty, 'accept-ranges': 'bytes', 'content-range': `bytes ${a0}-${b0}/${buf.length}`, 'content-length': b0 - a0 + 1 }); s2.end(buf.subarray(a0, b0 + 1)); }
      else { s2.writeHead(200, { 'content-type': ty, 'accept-ranges': 'bytes', 'content-length': buf.length }); s2.end(buf); } });
    await new Promise((r2) => srv.listen(0, '127.0.0.1', r2));
    await copy.goto(`http://127.0.0.1:${srv.address().port}/copy.html`); await copy.waitForTimeout(800);
    const bar = () => copy.evaluate(() => { const v = document.getElementById('a'), k = document.createElement('canvas'); k.width = 80; k.height = 4; const x = k.getContext('2d'); x.drawImage(v, 0, 0, 80, 4); const d = x.getImageData(0, 0, 80, 1).data; let a = -1, b = -1; for (let i = 0; i < 80; i++) if (d[i * 4] > 180) { if (a < 0) a = i; b = i; } return { at: a < 0 ? null : (a + b + 1) / 2 / 80, t: v.currentTime, paused: v.paused }; });
    const span = 2700 - 600;
    for (const p of [0, 0.5, 1, 0.25]) {
      await copy.evaluate((y) => scrollTo(0, y), 300 + p * span); await copy.waitForTimeout(700);
      const b = await bar(), want = (p * 700 + 50) / 800;
      assert.ok(b.paused, 'the film is never playing');
      assert.ok(b.at != null && Math.abs(b.at - want) < 0.04, `at ${p} of the way the bar stands where the live drawing has it (${want.toFixed(2)}): ${JSON.stringify(b)}`);
    }
    srv.close();
    console.log('ok: a film that plays as the page scrolls is recorded and follows the scroll in the copy');
  }
} finally { await browser.close(); fs.rmSync(out, { recursive: true, force: true }); }
process.exit(0);
