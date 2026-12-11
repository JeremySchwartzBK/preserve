// The other-widths comparison photographs the live page as a visitor's window leaves it: with its bars hidden, then
// one real change of width. Horizon answers the bar going with a header-group height of 0 and any real resize with
// the header's own height; the copy holds the second (the capture reads it the same way), so the live photo taken
// without the resize stood 60 px taller at the top and held My Cedar and Stone by that alone (2026-12-11).
// Usage: node test-resize-live-settles.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'shopify';
const { resizeCheck } = await import('./resize.mjs');

const page = (bar, script) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:22px/1.5 sans-serif}
.shopify-section--announcement-bar{height:43px;background:#222;color:#fff}header{height:60px;background:#eee}
#hero{height:calc(560px - var(--header-group-height));background:#876}section{padding:40px;border-bottom:8px solid #e3f7ec}</style>
<body style="--header-group-height: ${bar ? 103 : 60}px">${bar ? '<div class="shopify-section--announcement-bar" id="bar">Free shipping</div>' : ''}<header>Store</header><div id="hero"></div>
${'<div style="height:37px;background:#124"></div><div style="height:53px;background:#fd8"></div>'.repeat(12)}${script}`;
const THEME = `<script>var bar=document.getElementById('bar'),hd=document.querySelector('header');
function set(v){document.body.style.setProperty('--header-group-height',v+'px')}
function shown(){return getComputedStyle(bar).display!=='none'&&getComputedStyle(bar).visibility!=='hidden'&&bar.offsetHeight>0}
new ResizeObserver(function(){set(shown()?103:0)}).observe(bar);
setInterval(function(){if(!shown()&&!window.__r)set(0)},100);
var w0=innerWidth;addEventListener('resize',function(){if(innerWidth===w0)return;w0=innerWidth;window.__r=1;set(shown()?103:hd.offsetHeight)});</script>`;
const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(q.url.startsWith('/live') ? page(true, THEME) : page(false, '')); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const r = (await resizeCheck(`${base}/live`, `${base}/c`, fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rls-')), { widths: { mobile: [360] } })).mobile[0];
srv.close(); assert.ok(!r.error, r.error); if (process.env.DBG) console.log(JSON.stringify(r).slice(0, 700));
assert.ok(r.firstScreen.pct < 1, `the live photo is taken once the page has settled as a resized window leaves it: ${r.firstScreen.pct}%`);
console.log('resize live settles: ok');
process.exit(0);
