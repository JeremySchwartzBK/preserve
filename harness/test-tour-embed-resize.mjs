// Resizing an embed (Jeremy, 2027-01-01, website demo): the Tour keeps one size rule all the way (at least 80% of normal,
// test-tour-embed-readable.mjs), hides only while the frame is too small to read it, and comes back as it was, the same
// stop open at the same size. A layout swap that reloads the Preserve (the website demo changes to the phone layout on
// narrow windows) doesn't count as the visitor closing the Tour, so it still starts open when the desktop comes back.
// Usage: node test-tour-embed-resize.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';
import { frameScale } from '../platform/worker/src/index.js';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = { site: 'rsz', intro: { title: 'A portfolio', body: 'The client needed a website.' }, start: { desktop: true, phone: false },
  spots: [{ id: 's1', sel: '#a', x: 0.3, y: 0.5, title: 'One', body: 'First stop.' }, { id: 's2', sel: '#b', x: 0.5, y: 0.2, title: 'Two', body: 'Second stop.' }] };
const inner = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="a" style="height:700px;background:#ddd"></div><div id="b" style="height:1500px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script>${frameScale()}</body>`;
// An embed whose box can be resized, scaling its frame and telling it the scale, like our embed codes and the website.
const outer = `<!doctype html><body style="margin:0"><div id="box" style="position:relative;overflow:hidden"></div><script>
var box=document.getElementById('box'),f=null,lay='';
window.size=function(w,h,layout){var v=layout==='mobile'?390:1440;if(!f||lay!==layout){if(f)f.remove();f=document.createElement('iframe');f.src='/c/x/'+layout;f.style.cssText='position:absolute;left:0;top:0;border:0;transform-origin:0 0';f.addEventListener('load',post);box.appendChild(f);lay=layout}
  var s=Math.min(1,w/v);box.style.width=w+'px';box.style.height=h+'px';f.style.width=v+'px';f.style.height=Math.ceil(h/s)+'px';f.style.transform='scale('+s+')';f._s=s;post()};
function post(){try{f.contentWindow.postMessage({type:'preserve-scale',scale:f._s},'*')}catch(e){}}
</script></body>`;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html'); r.end(u.pathname.startsWith('/c/') ? inner : outer);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 1000, height: 800 } });
await p.goto(base + '/');
const frame = async () => (await p.$('#box iframe')).contentFrame();
const size = async (w, h, layout = 'desktop') => { await p.evaluate(([a, b, c]) => window.size(a, b, c), [w, h, layout]); await p.waitForTimeout(900); };
const look = async () => { const f = await frame(); await f.waitForLoadState(); return f.evaluate(() => {
  const k = parseFloat(document.documentElement.style.getPropertyValue('--preserve-k')) || 1, c = document.querySelector('.pt-card.pt-stop'), panel = document.querySelector('.pt-panel');
  return { path: location.pathname, small: !!document.querySelector('.pt-small'), stop: c ? c.querySelector('.pt-title').textContent : '', panel: !!panel, text: c ? parseFloat(getComputedStyle(c).fontSize) * k : 0 }; }); };

await size(914, 514);
let r = await look();
assert.ok(r.panel, 'desktop starts with the Tour open, as set');
await (await frame()).evaluate(() => [...document.querySelectorAll('.pt-panel button')].find((b) => /Start tour/.test(b.textContent)).click()); await p.waitForTimeout(600);
r = await look(); const stop = r.stop, text = r.text; assert.ok(stop, 'a stop is open');
await size(760, 428); r = await look();
assert.equal(r.stop, stop, 'still the same stop when a little smaller'); assert.ok(Math.abs(r.text - text * (0.8 / (760 / 1440)) / (0.8 / (914 / 1440))) < 0.5, 'its text keeps the 80% rule');
await size(160, 120); r = await look();
assert.ok(r.small && !r.stop, 'hidden while the frame is too small to read');
await size(914, 514); r = await look();
assert.ok(!r.small, 'back once it fits'); assert.equal(r.stop, stop, 'with the same stop open'); assert.ok(Math.abs(r.text - text) < 0.2, `at the same size (${r.text} vs ${text})`);
// A layout swap reloads the Preserve; the visitor didn't close the Tour, so desktop starts open again.
await size(360, 600, 'mobile'); r = await look(); assert.equal(r.path, '/c/x/mobile'); assert.ok(!r.panel && !r.stop, 'phone layout is set not to start open');
await size(914, 514, 'desktop'); r = await look();
assert.equal(r.path, '/c/x/desktop'); assert.ok(r.panel, 'desktop starts open again after the phone layout');
// Closed by the visitor, it stays closed through a swap.
await (await frame()).evaluate(() => document.querySelector('.pt-panel [aria-label="Close"]').click()); await p.waitForTimeout(300);
await size(360, 600, 'mobile'); await size(914, 514, 'desktop'); r = await look();
assert.ok(!r.panel && !r.stop, 'closed by the visitor, it stays closed');
await browser.close(); server.close();
console.log('tour-embed-resize: ok');
