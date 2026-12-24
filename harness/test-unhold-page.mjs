// A page a smooth-scrolling library holds in place (lib.mjs unholdPage, check.mjs lockedPage): Locomotive Scroll's
// smooth mode sets <html> and <body> overflow hidden and pins main.app to the window, moving it up by script as the
// wheel turns (AvroKO, 2026-12-23: the copy could not be scrolled at all, and the check flagged only a layer left
// over it). The box is let go on the live page, so the window scrolls and the library's moves are overridden; the
// copy gets the same rule; the check fails a copy still held. A page whose fixed box is only a menu stays as it is.
// Usage: node test-unhold-page.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'any';
const { unholdPage, UNHOLD_CSS } = await import('./lib.mjs');
const { lockedPage } = await import('./check.mjs');

const words = 'A studio of designers and makers. '.repeat(20);
const held = `<!doctype html><html class="has-scroll-smooth"><head><style>html,body{margin:0;overflow:hidden;height:100%}main{position:fixed;top:0;left:0;width:100%}section{height:1200px;border-bottom:1px solid #000}</style></head>
<body><main class="app"><section>${words}</section><section>${words}</section><section>${words}</section></main>
<script>var y=0;addEventListener('wheel',function(e){y=Math.max(0,y+e.deltaY);document.querySelector('main').style.transform='translate3d(0,'+(-y)+'px,0)'},{passive:true});</script></body></html>`;
const menu = `<!doctype html><html><head><style>body{margin:0}nav{position:fixed;top:0;left:0;width:100%;height:60px;background:#eee}section{height:1200px}</style></head>
<body><nav>Menu</nav><section>${words}</section><section>${words}</section></body></html>`;
const b = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const scrollsTo = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(50); return p.evaluate(() => scrollY); };

  await p.setContent(held);
  assert.equal(await scrollsTo(1000), 0, 'held: the window does not scroll');
  assert.equal(await p.evaluate(lockedPage), true, 'the check counts a held page as locked');
  assert.equal(await unholdPage(p), 'main.app', 'the box that holds the page is let go');
  assert.equal(await scrollsTo(1000), 1000, 'the window scrolls once the box is let go');
  await p.mouse.move(600, 400); await p.mouse.wheel(0, 500); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('main')).transform), 'none', 'the library\'s moves of the box are overridden');
  assert.equal(await p.evaluate(lockedPage), false, 'let go, it is not locked');
  assert.equal(await unholdPage(p), '', 'a second call does nothing');

  // The copy: the marks as the capture saved them, and the rule the build adds.
  await p.setContent(held.replace('<html class', '<html data-pv-unheld class').replace('<main class', '<main data-pv-held class').replace('</head>', `<style id="pv-unhold">${UNHOLD_CSS}</style></head>`).replace(/<script>.*<\/script>/, ''));
  assert.equal(await scrollsTo(1500), 1500, 'the copy scrolls');
  assert.equal(await p.evaluate(lockedPage), false, 'and passes');

  await p.setContent(menu);
  assert.equal(await unholdPage(p), '', 'a pinned menu bar is not a held page');
  assert.equal(await p.evaluate(lockedPage), false, 'nor locked');

  process.env.PRESERVE_OFF = 'unholdPage';
  await p.setContent(held);
  assert.equal(await unholdPage(p), '', 'switch off: left held');
  delete process.env.PRESERVE_OFF;
  console.log('unhold-page: ok');
} finally { await b.close(); }
