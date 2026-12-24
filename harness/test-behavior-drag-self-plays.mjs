// A slideshow that changes by itself every few seconds is not taken for one that follows a swipe (behavior.mjs
// probeBehavior, "dragSelfPlays"). De Bildung Academie's hero fades to its next picture every 6.5 s and takes no
// swipes; the fade fell inside the check's swipe on the live page and the copy was held as "drag-lost" on a phone
// (2026-12-23). The made-up page changes its picture 300 ms into the first touch, as if by chance, and then every
// six seconds by itself: the check watches it, sees it change untouched, swipes again while it is quiet and finds
// it does not follow. A row that really scrolls under the finger is still found. Rule off: fooled as before.
// Usage: node test-behavior-drag-self-plays.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';

const row = '<div style="flex:0 0 240px;height:200px;background:linear-gradient(90deg,#c33,#33c)"></div>'.repeat(4);
const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}
.swiper{height:300px;background:#c33}.row{display:flex;overflow-x:auto;height:200px}.tall{height:1400px}</style></head><body>
<section id="hero" data-section-id="hero"><div class="swiper" id="sw"></div></section>
<section id="s1" data-section-id="s1"><div class="row">${row}</div></section><div class="tall"></div>
<script>var k=0,C=['#c33','#3c3','#33c'],sw=document.getElementById('sw'),going=0;function next(){k++;sw.style.background=C[k%3]}
addEventListener('touchstart',function(){if(going)return;going=1;setTimeout(function(){next();setInterval(next,6000)},300)},true);</script></body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(PAGE); }).listen(0);
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'dragSelfPlays'; else delete process.env.PRESERVE_OFF;
  const { probeBehavior } = await import('./behavior.mjs');
  const browser = await launch();
  try { return (await probeBehavior(browser, `http://localhost:${srv.address().port}/`, 'mobile')).drag; } finally { await browser.close(); }
};
try {
  let d = await run(false);
  const key = (d, re) => Object.keys(d).find((k) => re.test(k));
  assert.ok(key(d, /hero/) && d[key(d, /hero/)].self && d[key(d, /hero/)].dragged < 0.05, 'the slideshow is seen to change by itself and not to follow the swipe: ' + JSON.stringify(d));
  assert.ok(key(d, /s1/) && d[key(d, /s1/)].dragged > 0.05 && !d[key(d, /s1/)].self, 'the row that scrolls under the finger is still found: ' + JSON.stringify(d));
  d = await run(true);
  assert.ok(d[key(d, /hero/)].dragged >= 0.1 && !d[key(d, /hero/)].self, 'with the rule off the chance change counts as following the swipe: ' + JSON.stringify(d));
  console.log('ok: a slideshow that changes by itself is not taken for one that follows a swipe');
} finally { srv.close(); }
process.exit(0);
