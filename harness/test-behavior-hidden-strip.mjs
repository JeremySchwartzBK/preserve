// A sideways list inside a closed menu drawer (hidden, parked off the left edge) is not dragged by the check: the
// drag landed on whatever part of the page was there instead and was counted for the drawer's block, so a store's
// header "moved when dragged on the live page" (a Horizon theme, Shopify measuring K6). A row on show still is.
// Usage: node test-behavior-hidden-strip.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { probeBehavior } from './behavior.mjs';
import { launch } from './lib.mjs';

const row = '<div style="flex:0 0 240px;height:200px;background:linear-gradient(90deg,#c33,#33c)"></div>'.repeat(4);
const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}
.drawer{position:fixed;top:0;left:0;width:370px;height:100%;transform:translateX(-100%);visibility:hidden}
.list{display:flex;overflow-x:auto;width:370px;height:220px;margin-top:300px}.row{display:flex;overflow-x:auto;height:200px}
.tall{height:1400px}</style></head><body>
<section id="head" data-section-id="head"><div class="drawer"><ul class="list" style="padding:0">${row}</ul></div><div style="height:80px"></div></section>
<section id="s1" data-section-id="s1"><div class="row">${row}</div></section><div class="tall"></div></body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(PAGE); }).listen(0);
const browser = await launch();
try {
  const live = await probeBehavior(browser, `http://localhost:${srv.address().port}/`, 'mobile');
  const keys = Object.keys(live.drag);
  assert.ok(keys.some((k) => /s1/.test(k)) && live.drag[keys.find((k) => /s1/.test(k))].dragged > 0.05, 'the row on show is dragged and moves: ' + JSON.stringify(live.drag));
  assert.ok(!keys.some((k) => /head/.test(k)), 'the closed drawer\'s list is not: ' + JSON.stringify(live.drag));
  console.log('behavior hidden strip: ok');
} finally { await browser.close(); srv.close(); }
