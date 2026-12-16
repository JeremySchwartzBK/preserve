// A booking form that another company's server draws, and that never arrived, gets a plain stand-in of our own
// (lib.mjs embedStandIns). The Babe, Dec 15 spot check, gap row 209: the booking service turns away browsers coming
// from a data centre, so the box where every visitor sees a small form (party size, date, time, a button) was empty at
// capture and in the copy. The stand-in page: a box holding the service's loader script, asked for in the wide dark
// layout. Three loads: the service refuses (stand-in, in the size its loader gives for that layout, with a button that
// sends nothing); the service answers and draws its frame (no stand-in); the frame arrives after our first look (the
// stand-in is taken away again). The check's own preparation of the live page (hideOverlays) places the same stand-in.
// Usage: node test-embed-stand-in.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { embedStandIns, hideOverlays } from './lib.mjs';

const html = `<!doctype html><body style="margin:0"><p>Book a table</p><div id="reservation-widget">
<script src="https://www.opentable.com/widget/reservation/loader?rid=1&type=standard&theme=wide&dark=true&iframe=true&lang=en-US"></script></div><p id="after">after</p></body>`;
const DRAW = `(function(){var s=document.currentScript,f=document.createElement('iframe');f.src='https://www.opentable.com/booking/frame';f.width=840;f.height=350;s.parentNode.insertBefore(f,s)})();`;
const LATE = `(function(){var s=document.currentScript;window.draw=function(){var f=document.createElement('iframe');f.src='https://www.opentable.com/booking/frame';f.width=840;f.height=350;s.parentNode.insertBefore(f,s)}})();`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const open = async (how) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('**/*', (r) => {
    const u = r.request().url();
    if (u === 'https://site.test/') return r.fulfill({ contentType: 'text/html', body: html });
    if (/widget\/reservation\/loader/.test(u)) return how === 'refused' ? r.abort('connectionreset') : r.fulfill({ contentType: 'text/javascript', body: how === 'late' ? LATE : DRAW });
    return r.fulfill({ contentType: 'text/html', body: '<body>frame</body>' });
  });
  await page.goto('https://site.test/'); await page.waitForTimeout(1700);
  return page;
};
const st = (page) => page.evaluate(() => { const f = document.querySelector('[data-pv-embed-standin]'), r = f && f.getBoundingClientRect(); return { n: document.querySelectorAll('[data-pv-embed-standin]').length, w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0, button: f ? f.querySelector('button[type=submit]').textContent : '', after: Math.round(document.getElementById('after').getBoundingClientRect().top) }; });

{ // refused: one stand-in, 840 x 350, the page below moves down by it; a second run adds nothing; the button sends nothing
  const page = await open('refused');
  const before = await st(page); assert.equal(before.n, 0);
  const out = await embedStandIns(page);
  assert.deepEqual(out, [{ name: 'booking form', w: 840, h: 350 }]);
  const a = await st(page); assert.deepEqual({ n: a.n, w: a.w, h: a.h, button: a.button }, { n: 1, w: 840, h: 350, button: 'Find a Table' });
  assert.ok(a.after - before.after >= 340, `the page below makes room (${before.after} -> ${a.after})`);
  assert.deepEqual(await embedStandIns(page), [], 'a second run adds nothing'); assert.equal((await st(page)).n, 1);
  await page.click('[data-pv-embed-standin] button'); await page.waitForTimeout(200);
  assert.equal(page.url(), 'https://site.test/', 'the button sends nothing');
  await page.close();
}
{ // a window narrower than the wide layout gets the narrow one, as the service's own loader decides
  const page = await open('refused'); await page.setViewportSize({ width: 390, height: 800 }); const out = await embedStandIns(page);
  assert.deepEqual(out, [{ name: 'booking form', w: 224, h: 301 }]); const a = await st(page); assert.deepEqual([a.w, a.h], [224, 301]); await page.close();
}
{ // like the service's frame, the stand-in keeps its size in a box that is shorter than it
  const page = await open('refused'); await page.addStyleTag({ content: '#reservation-widget{display:flex;flex-direction:column;height:105px}' });
  await embedStandIns(page); const a = await st(page); assert.deepEqual([a.w, a.h], [840, 350]); await page.close();
}
{ // the service answered: its own frame is there, nothing of ours
  const page = await open('drawn');
  assert.deepEqual(await embedStandIns(page), []); assert.equal((await st(page)).n, 0); await page.close();
}
{ // the frame arrives after our first look: the stand-in goes again
  const page = await open('late'); await embedStandIns(page); assert.equal((await st(page)).n, 1);
  await page.evaluate(() => window.draw()); await embedStandIns(page);
  assert.equal((await st(page)).n, 0, 'taken away once the real form is there'); await page.close();
}
{ // the check prepares the live page the same way
  const page = await open('refused'); await hideOverlays(page); assert.equal((await st(page)).n, 1); await page.close();
}
await browser.close();
console.log('ok: a booking form that never arrived gets a stand-in; one that did is left alone');
