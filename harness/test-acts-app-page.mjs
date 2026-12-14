// Pages drawn by an app framework (React and the like) fail when elements they drew are taken out or put back by
// anyone else, and replace the whole page with their error screen. flora.ai: the hover and press tests did that, so
// its whole desktop copy was "This page couldn't load" (2026-12-14, gap row 194). Here a small stand-in app swaps a
// menu label on hover, swaps a panel on click, and runs a box that adds and removes its own lines on a clock; any of
// them meeting an element it no longer owns shows the error screen. The tests must leave it working, and still keep
// the hover menu.
// Usage: node test-acts-app-page.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const PAGE = `<!doctype html><html><body style="margin:0;font:16px sans-serif">
<div id="root"><nav style="height:60px"><button id="menu" style="margin:10px;width:120px;height:40px"><span>Product</span></button></nav>
<div id="panelBox"></div><button id="tab" style="margin:10px;width:120px;height:40px">Tab</button><div id="tabBox"><p>First tab with enough words to count as page content here</p></div>
<div id="hero"></div></div>
<script src="https://app.test/app.js"></script></body></html>`;
const APP = `document.body.__reactFiber$test = {};
function fail(){ document.body.innerHTML = '<h1>This page couldn’t load</h1>'; }
function own(p, n){ try { p.removeChild(n); } catch (e) { fail(); throw e; } }
// Hover menu: the app adds its panel on enter and takes that same panel out on leave.
var menu = document.getElementById('menu'), box = document.getElementById('panelBox'), panel = null;
menu.addEventListener('mouseenter', function(){ if (panel) return; panel = document.createElement('div'); panel.id = 'panel'; panel.style.cssText = 'height:200px;background:#ccc'; panel.textContent = 'Canvas, Ivy, Brand OS and every model in one place'; box.appendChild(panel); });
menu.addEventListener('mouseleave', function(){ if (!panel) return; own(box, panel); panel = null; });
// A tab press swaps the panel element for a new one; pressing again swaps it back.
var tab = document.getElementById('tab'), tabBox = document.getElementById('tabBox'), cur = tabBox.firstElementChild, alt = null;
tab.addEventListener('click', function(){ var n = document.createElement('p'); n.textContent = (alt ? 'First' : 'Second') + ' tab with enough words to count as page content here'; own(tabBox, cur); tabBox.appendChild(n); cur = n; alt = !alt; });
// A hero that adds a line and takes it out again, by itself.
var hero = document.getElementById('hero'), line = null;
setInterval(function(){ if (line) { own(hero, line); line = null; } else { line = document.createElement('p'); line.textContent = 'On it. Working in Photoshop'; hero.appendChild(line); } }, 300);
`;
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await ctx.route('https://app.test/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: APP }));
  await page.goto('https://site.test/');
  await page.waitForTimeout(500);
  const r = await recordInteractions(page, 'desktop');
  await page.mouse.move(450, 650); await page.waitForTimeout(1500);
  // The app goes on working afterwards: the tab swaps again and the menu opens and closes again.
  await page.click('#tab'); await page.hover('#menu'); await page.mouse.move(450, 650); await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => !!document.getElementById('root')), true, 'the app is still running: ' + JSON.stringify(r).slice(0, 300));
  assert.ok(r.appPage, 'seen as an app page');
  assert.ok(r.states.some((s) => s.k === 'h'), 'the hover menu is kept: ' + JSON.stringify(r).slice(0, 300));
  console.log('acts app page: ok');
} finally { await browser.close(); }
