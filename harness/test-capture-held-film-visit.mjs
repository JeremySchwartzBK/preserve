// A silent film with an "autoplay" of its own that the site keeps still until it is in view (Hadrian's factory film,
// 1,000 px down the desktop page: the site pauses it at once and plays it when it comes in). It stood at its start
// when the capture ended, was taken for one the page holds for good (data-pv-vheld, its autoplay taken off), and stood
// still in the copy (custom-built sites, round 5, 2026-12-23). It is now visited like a film without autoplay, seen
// playing, and keeps its autoplay. A film the page builds again after it played (React; Hadrian, round 6) is not
// taken for one held for good either (PRESERVE_OFF=playedSrcKept). One the site really holds still stays held. Other platforms only;
// PRESERVE_OFF=heldFilmVisit. Usage: node test-capture-held-film-visit.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep } = await import('./lib.mjs');
const { visitSilentVideos, settleHoverVideos } = await import('./capture.mjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-held-')), file = path.join(tmp, 'v.webm');
const PAGE = `<!doctype html><body><div style="height:3000px"></div>
<video id="inview" muted autoplay loop playsinline style="display:block;width:160px;height:90px"><source src="/v.webm" type="video/webm"></video><div style="height:2000px"></div>
<video id="still" muted autoplay playsinline style="display:block;width:160px;height:90px"><source src="/v.webm" type="video/webm"></video><div style="height:2000px"></div>
<script>var a=document.getElementById('inview'),s=document.getElementById('still');[a,s].forEach(function(v){v.pause();v.addEventListener('play',function(){if(!v.__go){v.pause();v.currentTime=0}})});
new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){a.__go=1;a.play()}})}).observe(a);</script></body>`;
const browser = await launch();
try {
  { const rec = await browser.newPage();
    const b64 = await rec.evaluate(() => new Promise((done) => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); let n = 0;
      const t = setInterval(() => { x.fillStyle = `hsl(${(n += 20) % 360} 70% 50%)`; x.fillRect(0, 0, 160, 90); }, 50);
      const r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = []; r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { clearInterval(t); const f = new FileReader(); f.onload = () => done(f.result.split(',')[1]); f.readAsDataURL(new Blob(parts, { type: 'video/webm' })); };
      r.start(); setTimeout(() => r.stop(), 1500); }));
    fs.writeFileSync(file, Buffer.from(b64, 'base64')); await rec.close(); }
  let rebuild = false;
  const run = async () => {
    const page = await browser.newPage();
    await page.route('https://site.test/**', (r) => (r.request().url().endsWith('.webm') ? r.fulfill({ contentType: 'video/webm', body: fs.readFileSync(file) }) : r.fulfill({ contentType: 'text/html', body: PAGE })));
    await page.goto('https://site.test/'); await sleep(1500);
    await visitSilentVideos(page);
    if (rebuild) { await page.evaluate(() => new Promise((done) => { const a = document.getElementById('inview'), n = a.cloneNode(true); n.preload = 'auto'; n.addEventListener('play', () => { n.pause(); n.currentTime = 0; }); a.replaceWith(n); scrollTo(0, 0); const t = setInterval(() => { if (n.readyState >= 4) { clearInterval(t); setTimeout(done, 200); } }, 50); setTimeout(() => { clearInterval(t); done(); }, 5000); })); }
    await page.evaluate(settleHoverVideos, !(process.env.PRESERVE_OFF || '').includes('playedSrcKept'));   // as capture.mjs calls it
    const r = await page.evaluate(() => Object.fromEntries(['inview', 'still'].map((id) => { const v = document.getElementById(id); return [id, v.hasAttribute('data-pv-vheld') ? 'held' : v.hasAttribute('autoplay') ? 'plays' : '?']; })));
    await page.close(); return r;
  };
  assert.deepEqual(await run(), { inview: 'plays', still: 'held' }, 'the film the site plays once in view keeps its autoplay; the one it holds still stays held');
  // The page builds the film again after it has played (React, Hadrian, round 6): the new one has not played and stands
  // at its start out of view, and is not taken for one held for good. The one held still, at the same address, still is.
  rebuild = true;
  assert.deepEqual(await run(), { inview: 'plays', still: 'held' }, 'a film the page built again after it played keeps its autoplay');
  process.env.PRESERVE_OFF = 'playedSrcKept';
  assert.deepEqual(await run(), { inview: 'held', still: 'held' }, 'with playedSrcKept off the rebuilt one is held, as before');
  delete process.env.PRESERVE_OFF; rebuild = false;
  process.env.PRESERVE_OFF = 'heldFilmVisit';
  assert.deepEqual(await run(), { inview: 'held', still: 'held' }, 'with the switch off it is held, as before (the test sees what it means to)');
  console.log('held film visit: ok');
} finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
