// A silent video the site's own code started is given its own "autoplay" at capture, so it plays in the copy with the
// script gone; one that never played is left as it is (capture.mjs markPlayedVideos).
// Lindsay Letters' theme starts its hero video from a <video-media> element (first Shopify round, 2026-12-09).
// And a video further down that the site starts only when it is in the window, a moment after it gets there, is
// visited first (visitSilentVideos), so it too is found to have played (Lindsay Letters' second video on phones).
// Usage: node test-capture-played-video.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { markPlayedVideos, visitSilentVideos } from './capture.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-vid-')), file = path.join(tmp, 'v.webm');
// The clip is recorded in the browser itself (a canvas, a second and a half long): the test machines have no ffmpeg.
const PAGE = `<!doctype html><body>
<video-media autoplay><video id="themed" muted loop playsinline preload="metadata"><source src="/v.webm" type="video/webm"></video></video-media>
<video id="idle" muted playsinline preload="metadata"><source src="/v.webm" type="video/webm"></video>
<video id="own" muted autoplay playsinline><source src="/v.webm" type="video/webm"></video>
<div style="height:5000px"></div><video id="lazy" muted loop playsinline preload="metadata" style="display:block;width:160px;height:90px"><source src="/v.webm" type="video/webm"></video><div style="height:2000px"></div>
<script>document.querySelector('video-media video').play();
new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)setTimeout(function(){e.target.play()},400)})}).observe(document.getElementById('lazy'));</script></body>`;
const browser = await launch();
try {
  { const rec = await browser.newPage();
    const b64 = await rec.evaluate(() => new Promise((done) => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); let n = 0;
      const t = setInterval(() => { x.fillStyle = `hsl(${(n += 20) % 360} 70% 50%)`; x.fillRect(0, 0, 160, 90); }, 50);
      const r = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = []; r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { clearInterval(t); const f = new FileReader(); f.onload = () => done(f.result.split(',')[1]); f.readAsDataURL(new Blob(parts, { type: 'video/webm' })); };
      r.start(); setTimeout(() => r.stop(), 1500); }));
    fs.writeFileSync(file, Buffer.from(b64, 'base64')); await rec.close(); }
  const page = await browser.newPage();
  await page.route('https://site.test/**', (r) => (r.request().url().endsWith('.webm') ? r.fulfill({ contentType: 'video/webm', body: fs.readFileSync(file) }) : r.fulfill({ contentType: 'text/html', body: PAGE })));
  await page.goto('https://site.test/'); await sleep(1200);
  assert.equal(await page.evaluate(() => document.getElementById('lazy').played.length), 0, 'the video further down has not played yet');
  assert.equal(await visitSilentVideos(page), 1, 'the video further down plays once visited');
  assert.equal(await page.evaluate(() => scrollY), 0, 'the page is left where it was');
  assert.equal(await page.evaluate(markPlayedVideos), 3, 'the videos that played silently are marked, and no other');
  const a = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('video')].map((v) => [v.id, [v.hasAttribute('autoplay'), v.hasAttribute('loop'), v.hasAttribute('data-pv-played')]])));
  assert.deepEqual(a.themed, [true, true, true], 'it gets autoplay and keeps its loop');
  assert.deepEqual(a.lazy, [true, true, true], 'the one further down gets autoplay too');
  assert.deepEqual(a.idle, [false, false, false], 'a video that never played is left alone');
  // One with its own autoplay is marked too, so that a site that draws it again (a Framer site after the tour of
  // widths, 2026-12-22) can't leave it without what starts it.
  assert.deepEqual(a.own, [true, false, true], 'one with its own autoplay keeps it');
  console.log('capture played video: ok');
} finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(0);
