// A site's own closeable notice bar across the top of the page is closed and left out of the copy, on sites that
// aren't Squarespace (Lantern, gap 158: a "Close Notification" bar inside the header; its script padded <main> and the
// header by the bar's height until closed). A header with a close-like control that is the site's menu, a bar lower
// down the page, a short close button with no message, and a Squarespace page (its own announcement bar is handled
// elsewhere) are left alone.
// Usage: node test-notice-bar.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = async (html, width = 1280) => {
  const p = await browser.newPage({ viewport: { width, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0}</style>${html}`);
  const n = await p.evaluate(markPromos);
  return { p, n, ids: await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id)) };
};
const lantern = `<header id="hdr" style="position:fixed;top:0;left:0;right:0;z-index:10;background:#123">
  <div id="note" style="background:#eee;padding:12px 40px 12px 20px;position:relative"><p>It's official: we are our own company now. Your login stays the same.</p>
  <button aria-label="Close Notification" style="position:absolute;right:10px;top:10px">x</button></div>
  <div style="height:60px;color:#fff">Logo <nav><a href="/a">A</a> <a href="/b">B</a> <a href="/c">C</a> <a href="/d">D</a></nav></div></header>
  <main id="main">${'<p>Story</p>'.repeat(60)}</main>
  <script>const n=document.getElementById('note'),m=document.getElementById('main');const pad=()=>{m.style.paddingTop=document.getElementById('hdr').offsetHeight+'px'};pad();
  n.querySelector('button').onclick=()=>{n.remove();pad()};</script>`;
for (const w of [1280, 390]) {
  const { p, n } = await page(lantern, w);
  assert.equal(n, 1, `the notice bar is found at ${w}`);
  assert.equal(await p.evaluate(() => !!document.getElementById('note')), false, `the bar is closed at ${w}`);
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('main')).paddingTop), await p.evaluate(() => document.getElementById('hdr').offsetHeight + 'px'), `the page moves up at ${w}`);
  await p.close();
}
{ // A menu panel's close button in the header is the site's own navigation, not a notice.
  const { p, ids } = await page(`<header style="height:80px"><div id="menu" style="padding:10px">Logo, about us and our work in the city <nav><a href="/a">A</a></nav><button aria-label="Close menu">x</button></div></header><main>${'<p>Story</p>'.repeat(30)}</main>`);
  assert.deepEqual(ids, [], 'a header menu with a close button'); await p.close();
}
{ // A dismissable box further down the page is not a top bar.
  const { p, ids } = await page(`<main>${'<p>Story</p>'.repeat(10)}<div id="tip" style="width:100%">Tip: you can save your place and come back to it later on. <button>Dismiss</button></div></main>`);
  assert.deepEqual(ids, [], 'a box further down'); await p.close();
}
{ // A bar whose close button only hides it stays in the page, marked so the copy leaves it out.
  const { p, ids } = await page(lantern.replace('n.remove();pad()', "n.style.display='none';pad()"));
  assert.deepEqual(ids, ['note'], 'a hidden bar is marked'); await p.close();
}
{ // A close button with no message beside it.
  const { p, ids } = await page(`<div id="x" style="width:100%"><button>Close</button></div><main>${'<p>Story</p>'.repeat(30)}</main>`);
  assert.deepEqual(ids, [], 'a bare close button'); await p.close();
}
{ // Squarespace pages are left to the Squarespace rules.
  const { p, ids } = await page(`<div id="siteWrapper">${lantern}</div>`);
  assert.deepEqual(ids, [], 'a Squarespace page'); await p.close();
}
await browser.close();
console.log('notice-bar: ok');
