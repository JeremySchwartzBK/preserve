// A film the page starts only once it has come into view, and then only after a wait (a theme's own watcher that
// fetches the file then). The check gave each film under two seconds from bringing it into view, so whether such a
// film read as playing was a matter of the moment: Yellowbox's four phone films read differently on the live page
// and on the copy while all of them play on both, and the copy was held for "a video doesn't play" (Shopify working
// set, 2026-12-25). A film that has not moved yet is given up to four more seconds, on both sides alike.
// With PRESERVE_OFF=filmSlowStart it reads as not playing, as before.
// Usage: node test-behavior-film-slow-start.mjs   (needs Playwright's Chromium)
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior } from './behavior.mjs';

const page = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}section{height:1400px}video{display:block;width:800px;height:450px;background:#888}</style>
<section data-section-id="s1"></section>
<section data-section-id="s2"><div class="sqs-block" id="block-film"><video muted playsinline></video></div></section>
<canvas id="c" width="320" height="180" style="position:absolute;left:-9999px"></canvas>
<script>
const c = document.getElementById('c'), g = c.getContext('2d'); let n = 0;
(function draw(){ g.fillStyle = 'hsl(' + (n += 7) % 360 + ',80%,50%)'; g.fillRect(0, 0, 320, 180); g.fillStyle = '#fff'; g.fillRect((n * 3) % 320, 0, 60, 180); requestAnimationFrame(draw); })();
// Each time the film comes into view it starts three seconds later; out of view it is dropped again.
const v = document.querySelector('video'); let timer = 0;
new IntersectionObserver((es) => { clearTimeout(timer); if (es[0].isIntersecting) timer = setTimeout(() => { v.srcObject = c.captureStream(30); v.play(); }, 3000); else { v.pause(); v.srcObject = null; } }, { threshold: 0.6 }).observe(v);
</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const on = await probeBehavior(b, `${base}/`, 'desktop');
  assert.equal(on.videos.length, 1, 'the film is seen: ' + JSON.stringify(on.videos));
  assert.equal(on.videos[0].playing, true, 'a film that starts three seconds after coming into view is read as playing: ' + JSON.stringify(on.videos[0]));
  assert.ok(on.videos[0].screenChanged > 0.003 && !on.videos[0].hiddenBy, 'and as showing, from a picture taken once it plays: ' + JSON.stringify(on.videos[0]));
  process.env.PRESERVE_OFF = 'filmSlowStart';
  const off = await probeBehavior(b, `${base}/`, 'desktop');
  assert.equal(off.videos[0].playing, false, 'the rule off: not playing, as before: ' + JSON.stringify(off.videos[0]));
  delete process.env.PRESERVE_OFF;
  console.log('behavior film slow start: ok');
} finally { await b.close(); srv.close(); }
