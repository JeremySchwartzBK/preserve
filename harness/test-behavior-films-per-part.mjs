// The check looks at six films on a page. Taken in page order, a part with many films used every look: Mini Mad
// Things' copy holds seven films in its row of shoppable cards and the live page fewer there (it builds each on a
// press), so the live look reached the collage further down and the copy's never did, and the copy was held for
// "a video plays in the collage on the live page, not in the copy" while its collage films play (Shopify round 5,
// 2026-12-26). The first film of each part of the page is looked at before any part's second. Other platforms.
// With PRESERVE_OFF=filmsPerPart the six are the first six, as before.
// Usage: node test-behavior-films-per-part.mjs   (needs Playwright's Chromium)
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior } from './behavior.mjs';

process.env.PRESERVE_PLATFORM = 'shopify';
const page = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}video{display:inline-block;width:150px;height:100px;background:#888}section{min-height:500px}</style>
<section id="shopify-section-cards" class="shopify-section">${'<video muted playsinline></video>'.repeat(7)}</section>
<section id="shopify-section-collage" class="shopify-section"><video class="plays" muted playsinline style="width:800px;height:450px"></video></section>
<canvas id="c" width="320" height="180" style="position:absolute;left:-9999px"></canvas>
<script>
const c = document.getElementById('c'), g = c.getContext('2d'); let n = 0;
(function draw(){ g.fillStyle = 'hsl(' + (n += 7) % 360 + ',80%,50%)'; g.fillRect(0, 0, 320, 180); g.fillStyle = '#fff'; g.fillRect((n * 3) % 320, 0, 60, 180); requestAnimationFrame(draw); })();
const v = document.querySelector('.plays'); v.srcObject = c.captureStream(30); v.play();
</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const on = await probeBehavior(b, `${base}/`, 'desktop');
  assert.ok(on.videos.some((v) => v.playing && /collage/.test(v.at?.blockId || '')), 'the film in the second part is looked at and reads as playing: ' + JSON.stringify(on.videos.map((v) => [v.at?.blockId, v.playing])));
  assert.ok(on.videos.length <= 6, 'still six looks at most');
  process.env.PRESERVE_OFF = 'filmsPerPart';
  const off = await probeBehavior(b, `${base}/`, 'desktop');
  assert.ok(!off.videos.some((v) => /collage/.test(v.at?.blockId || '')), 'the rule off: the first six in page order, as before: ' + JSON.stringify(off.videos.map((v) => [v.at?.blockId, v.playing])));
  delete process.env.PRESERVE_OFF;
  console.log('behavior films per part: ok');
} finally { await b.close(); srv.close(); }
