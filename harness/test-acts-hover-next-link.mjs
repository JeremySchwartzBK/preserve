// A menu opened by hover closes when the pointer moves on to the next, plain link of the menu bar (build.mjs
// ACT_SCRIPT). The bar is restyled while the menu is open, so it is a changed part of the menu's state; under the
// pointer the whole time, it kept the menu open until the pointer left the bar altogether, where the live menu
// closes at once (spot check 4). The menu's own panel, inside the bar, still keeps it open.
// Usage: node test-acts-hover-next-link.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';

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
} finally { await browser.close(); }
console.log('acts hover next link: ok');
process.exit(0);
