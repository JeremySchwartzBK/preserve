// The empty box that stands in for a frame that drew nothing stays out of the page's flow when the frame was held
// out of it (embed-still.mjs heldOutOfFlow, stillHtml). wepropel.org, Dec 23: a donate button pinned to the window's
// edge is a frame the provider fills; it drew nothing in our browser, its empty box was put in the flow after the
// footer, and the copy ended in an empty band 121 px tall. A frame in the flow keeps its room as before.
// Usage: node test-embed-blank-out-of-flow.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { heldOutOfFlow, stillHtml } from './embed-still.mjs';

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.setContent(`<!doctype html><body style="margin:0"><div style="height:1500px;background:#eee"></div><footer style="height:200px;background:#333"></footer>
    <iframe id="pin" src="about:blank" width="121" height="53" style="position:fixed!important;top:140px;left:0;border:0"></iframe>
    <div id="rel" style="position:relative;height:0"><iframe id="abs" src="about:blank" style="position:absolute;left:30px;top:-80px;width:100px;height:60px;border:0"></iframe></div>
    <iframe id="flow" src="about:blank" width="300" height="90" style="display:block;border:0"></iframe></body>`);
  const H0 = await page.evaluate(() => document.documentElement.scrollHeight);
  const pin = await page.$eval('#pin', heldOutOfFlow), abs = await page.$eval('#abs', heldOutOfFlow), flow = await page.$eval('#flow', heldOutOfFlow);
  assert.deepEqual(pin, { pos: 'fixed', l: 0, t: 140 }); assert.deepEqual(abs, { pos: 'absolute', l: 30, t: -80 }); assert.equal(flow, null);
  await page.evaluate((h) => { for (const id in h) document.getElementById(id).outerHTML = h[id]; }, { pin: stillHtml({ file: null, w: 121, h: 53, pin }), abs: stillHtml({ file: null, w: 100, h: 60, pin: abs }), flow: stillHtml({ file: null, w: 300, h: 90 }) });
  const H1 = await page.evaluate(() => document.documentElement.scrollHeight);
  assert.equal(H1, H0, `the page is as tall as it was (${H0} then ${H1})`);
  const r = await page.evaluate(() => [...document.querySelectorAll('.preserve-embed-blank')].map((e) => { const q = e.getBoundingClientRect(); return [getComputedStyle(e).position, Math.round(q.left), Math.round(q.top + scrollY), Math.round(q.width), Math.round(q.height)]; }));
  assert.deepEqual(r, [['fixed', 0, 140, 121, 53], ['absolute', 30, 1620, 100, 60], ['static', 0, 1700, 300, 90]], JSON.stringify(r));
  console.log('ok: the empty box for a frame held out of the flow stays out of it');
} finally { await browser.close(); }
