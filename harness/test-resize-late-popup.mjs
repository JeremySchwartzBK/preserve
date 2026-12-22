// A sign-up window that opens some seconds into the live page can open after the other-widths comparison has looked
// for pop-ups and before its photo: both live photos at 360 wide carried Mackage's sign-up sheet over the first
// screen, the copy rightly lacks it, and the phone copy was held for 52% differing (Shopify reruns, 2026-12-22).
// The live page is looked over once more just before each photo. Here the window opens half a second after the page's window is made
// one pixel wider, which the comparison does after its first look. Usage: node test-resize-late-popup.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'shopify';
const { resizeCheck } = await import('./resize.mjs');

const page = (script) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:22px/1.5 sans-serif}header{height:60px;background:#eee}#hero{height:500px;background:#876}
</style>
<header>Store</header><div id="hero"></div>${'<div style="height:37px;background:#124"></div><div style="height:53px;background:#fd8"></div>'.repeat(12)}
<x-pop id="pop"><p>Sign up and get 10% off your first order</p><input type="email" placeholder="E-mail"><button>Subscribe</button></x-pop>${script}`;
// The theme's own window element: its pinned layer is inside the component, the words and fields are handed in.
const THEME = `<script>customElements.define('x-pop',class extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<style>:host{display:none}:host([open]){display:block}.base{position:fixed;inset:0;z-index:999}.dim{position:fixed;inset:0;background:rgba(0,0,0,.5)}.box{position:relative;margin:60px 20px;padding:30px;background:#fff;height:420px}</style><div class="base"><div class="dim"></div><div class="box"><button aria-label="Close">\u00d7</button><slot></slot></div></div>'}});
var w0=innerWidth,t=0;addEventListener('resize',function(){if(innerWidth===w0+1&&!t)t=setTimeout(function(){document.getElementById('pop').setAttribute('open','')},450)});</script>`;
const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(q.url.startsWith('/live') ? page(THEME) : page('<style>x-pop{display:none}</style>')); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const run = async () => (await resizeCheck(`${base}/live`, `${base}/c`, (process.env.DBG_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rlp-'))), { widths: { mobile: [360] } })).mobile[0];
const r = await run(); assert.ok(!r.error, r.error);
assert.ok(r.firstScreen.pct < 1, `the live photo is taken without the window that opened late: ${r.firstScreen.pct}%`);
process.env.PRESERVE_OFF = 'promosBeforePhoto'; const o = await run(); delete process.env.PRESERVE_OFF;
assert.ok(o.firstScreen.pct > 20, `without the second look it is in the photo: ${o.firstScreen.pct}%`);
srv.close(); console.log('resize late popup: ok');
process.exit(0);
