// Going from one hover link to the next closes the first (build.mjs ACT_SCRIPT). ramp.com's four menus share one
// panel and restyle the whole menu bar while any is open; the bar, a changed part of every menu, stayed under the
// pointer, so no menu ever closed and each one's content was laid over the last. A link inside an open menu keeps
// that menu open.
// Usage: node test-acts-hover-swap.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';

const acts = [
  { k: 'h', t: ['a'], ch: { bar: { c: [['open'], []] }, panel: { a: { 'data-state': ['closed', 'open'] } } }, add: ['pa'], u: { leave: true } },
  { k: 'h', t: ['b'], ch: { bar: { c: [['open'], []] }, panel: { a: { 'data-state': ['closed', 'open'] } } }, add: ['pb'], u: { leave: true } },
  { k: 'h', t: ['in'], ch: { in: { c: [['lit'], []] } }, add: [], u: { leave: true } },
];
const PAGE = `<!doctype html><html><body style="margin:0"><style>#bar{position:fixed;top:0;left:0;width:100%;height:60px}
#bar button{position:absolute;top:10px;width:100px;height:40px}#panel{position:absolute;top:60px;left:0;width:600px}
#panel[data-state=closed]{display:none}#panel>div{height:200px}</style>
<div id="bar" data-pv-at="bar"><button data-pv-at="a" style="left:20px">One</button><button data-pv-at="b" style="left:140px">Two</button>
<div id="panel" data-pv-at="panel" data-state="closed"><div id="pa" data-pv-at="pa" style="display:none!important"><a id="in" data-pv-at="in" style="display:block;height:40px">inner</a></div>
<div id="pb" data-pv-at="pb" style="display:none!important">two</div></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(PAGE);
  const look = () => page.evaluate(() => ['pa', 'pb'].map((i) => getComputedStyle(document.getElementById(i)).display !== 'none').concat(document.getElementById('panel').getAttribute('data-state'), document.getElementById('bar').className, document.getElementById('in').className));
  await page.mouse.move(400, 500);
  await page.mouse.move(70, 30, { steps: 4 });
  await page.waitForTimeout(300);
  assert.deepEqual(await look(), [true, false, 'open', 'open', ''], 'the first menu opens');
  await page.mouse.move(190, 30, { steps: 4 });
  await page.waitForTimeout(300);
  assert.deepEqual(await look(), [false, true, 'open', 'open', ''], 'the second menu takes the place of the first');
  await page.mouse.move(70, 30, { steps: 4 });
  await page.waitForTimeout(300);
  await page.mouse.move(70, 80, { steps: 4 });
  await page.waitForTimeout(300);
  assert.deepEqual(await look(), [true, false, 'open', 'open', 'lit'], 'a link inside the open menu keeps the menu open');
  await page.mouse.move(700, 500, { steps: 4 });
  await page.waitForTimeout(400);
  assert.deepEqual(await look(), [false, false, 'closed', '', ''], 'leaving closes everything');
} finally { await browser.close(); }
console.log('acts hover swap: ok');
process.exit(0);
