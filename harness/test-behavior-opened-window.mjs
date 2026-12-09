// A window the check's own tests open over the live page (a drag that lands on a button) is closed before the scroll
// test, by loading the page afresh when Escape doesn't: left open, it made every section read as "changes as the page
// scrolls" on the live page only (Lindsay Letters' "Frame styles" window, first Shopify round 2026-12-09).
// Usage: node test-behavior-opened-window.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';
import { probeBehavior } from './behavior.mjs';

const PAGE = `<!doctype html><style>body{margin:0;font:16px sans-serif}section{height:700px;padding:40px}
.carousel{display:flex;width:100%;height:300px;overflow:hidden}.carousel>button{flex:0 0 50%;border:0;background:#dde}
#win{position:fixed;inset:60px;background:#fff;box-shadow:0 0 0 2000px rgba(0,0,0,.5);display:none;z-index:9}</style>
<section data-section-id="one" style="background:#eee"><div class="carousel"><button id="b1">Frame styles</button><button>Other</button><button>More</button></div></section>
<section data-section-id="two" style="background:linear-gradient(#c96,#963)"><h2>Two</h2></section>
<section data-section-id="three" style="background:linear-gradient(#69c,#369)"><h2>Three</h2></section>
<div id="win"><h2>Frame styles</h2></div>
<script>for (const b of document.querySelectorAll('.carousel button')) b.addEventListener('mousedown', () => { document.getElementById('win').style.display = 'block'; });</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(PAGE); }).listen(0);
const browser = await launch();
try {
  const out = await probeBehavior(browser, `http://127.0.0.1:${srv.address().port}/`, 'desktop', {});
  assert.ok(!out.error, out.error);
  assert.equal(out.reloaded, true, 'the page was loaded afresh once the window was found open');
  for (const k of ['section:two', 'section:three']) assert.ok(out.scroll[k] && out.scroll[k].scrolled < 0.02, `${k} scrolls plainly: ${JSON.stringify(out.scroll[k])}`);
  console.log('behavior-opened-window: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
