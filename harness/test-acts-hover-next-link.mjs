// A menu opened by hover closes when the pointer moves on to the next, plain link of the menu bar (build.mjs
// ACT_SCRIPT). The bar is restyled while the menu is open, so it is a changed part of the menu's state; under the
// pointer the whole time, it kept the menu open until the pointer left the bar altogether, where the live menu
// closes at once (spot check 4). The menu's own panel, inside the bar, still keeps it open.
// Usage: node test-acts-hover-next-link.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const acts = [
  { k: 'h', t: ['a'], ch: { bar: { c: [['open'], []] }, panel: { a: { 'data-state': ['closed', 'open'] } } }, add: [], u: { leave: true } },
];
const PAGE = `<!doctype html><html><body style="margin:0"><style>#bar{position:fixed;top:0;left:0;width:100%;height:60px}
#bar>a{position:absolute;top:10px;width:100px;height:40px;display:block}#panel{position:absolute;top:60px;left:0;width:600px;height:200px}
#panel[data-state=closed]{display:none}</style>
<div id="bar" data-pv-at="bar"><a data-pv-at="a" style="left:20px">Menu</a><a href="#x" style="left:140px"><span style="display:block;height:40px">Plain</span></a>
<div id="panel" data-pv-at="panel" data-state="closed"><a href="#y" style="display:block;height:40px">inner</a></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(PAGE);
  const look = () => page.evaluate(() => [document.getElementById('panel').getAttribute('data-state'), document.getElementById('bar').className]);
  await page.mouse.move(400, 500);
  await page.mouse.move(70, 30, { steps: 4 });
  await page.waitForTimeout(300);
  assert.deepEqual(await look(), ['open', 'open'], 'the menu opens');
  await page.mouse.move(70, 80, { steps: 4 });
  await page.waitForTimeout(400);
  assert.deepEqual(await look(), ['open', 'open'], 'a link inside the menu panel keeps the menu open');
  await page.mouse.move(70, 30, { steps: 4 });
  await page.waitForTimeout(300);
  await page.mouse.move(190, 30, { steps: 4 });
  await page.waitForTimeout(400);
  assert.deepEqual(await look(), ['closed', ''], 'the next link of the bar closes the menu');
  // A header menu that came while an add-on took its own box out of the page is tried once more, and kept (Primitive
  // Skate's Shop menu, Shopify, 2027-01-02; interact.mjs menuTwice).
  const SITE = `<!doctype html><html><head><style>body{margin:0;height:3000px}li{display:inline-block;width:120px;height:50px}.sub{display:none;position:absolute;top:50px;left:0;width:700px;height:300px;background:#dde}.open .sub{display:block}</style></head><body><header><ul style="margin:0;padding:0">
<li class="has-sub-menu" id="m"><a href="/all">Shop</a><div class="sub"><a href="/a">Decks</a><a href="/b">Shirts</a></div></li><li><a href="/news">News</a></li></ul></header><div id="late"><p>Loading the reviews our visitors wrote about these boards</p></div><script src="https://theme.test/m.js"></script></body></html>`;
  const JS = `document.addEventListener('DOMContentLoaded', function () { var m = document.getElementById('m'); m.addEventListener('mouseenter', function () { m.classList.add('open'); var l = document.getElementById('late'); if (l && !window.was) { window.was = 1; l.firstChild.remove(); } }); m.addEventListener('mouseleave', function () { m.classList.remove('open'); }); });`;
  process.env.PRESERVE_PLATFORM = 'shopify';
  for (const off of ['', 'menuTwice']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await c.route('https://theme.test/m.js', (r) => r.fulfill({ contentType: 'text/javascript', body: JS }));
    await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://site.test/'); await p.waitForTimeout(400);
    const rec = await recordInteractions(p, 'desktop');
    assert.equal(rec.states.some((s) => /has-sub-menu/.test(s.what)), !off, (off || 'on') + ': ' + JSON.stringify(rec)); await c.close();
  }
} finally { await browser.close(); }
console.log('acts hover next link: ok');
process.exit(0);
