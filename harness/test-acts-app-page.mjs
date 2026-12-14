// A part that swaps its own elements on a clock (flora.ai's hero types prompts and swaps reply boxes by itself) made
// every hover and press elsewhere read as "replaces part of the page", so flora's header menus were not kept
// (2026-12-14). The tests now watch the page first and leave such parts out of what a press changed. Here a stand-in
// app (its elements carry framework keys, and it shows an error screen if anyone else moves them) has a hover menu,
// a tab, and a box that swaps itself every 400 ms: the menu must be kept and the app must keep working.
// Usage: node test-acts-app-page.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const PAGE = `<!doctype html><html><body style="margin:0;font:16px sans-serif">
<div id="root"><nav style="height:60px"><button id="menu" style="margin:10px;width:120px;height:40px"><span>Product</span></button></nav>
<div id="panelBox"></div><button id="tab" style="margin:10px;width:120px;height:40px">Tab</button><div id="tabBox"><p>First tab with enough words to count as page content here</p></div>
<div id="hero"></div></div>
<script src="https://app.test/app.js"></script></body></html>`;
const APP = `function mk(t){ var e = document.createElement(t); e.__reactFiber$test = {}; return e; }
document.querySelectorAll('#root, #root *').forEach(function(e){ e.__reactFiber$test = {}; });
function fail(){ document.body.innerHTML = '<h1>This page couldn’t load</h1>'; }
function own(p, n){ try { p.removeChild(n); } catch (e) { fail(); throw e; } }
// Hover menu: the app adds its panel on enter and takes that same panel out on leave.
var menu = document.getElementById('menu'), box = document.getElementById('panelBox'), panel = null;
menu.addEventListener('mouseenter', function(){ if (panel) return; panel = mk('div'); panel.id = 'panel'; panel.style.cssText = 'height:200px;background:#ccc'; panel.textContent = 'Canvas, Ivy, Brand OS and every model in one place'; box.appendChild(panel); });
menu.addEventListener('mouseleave', function(){ if (!panel) return; own(box, panel); panel = null; });
// A tab press swaps the panel element for a new one; pressing again swaps it back.
var tab = document.getElementById('tab'), tabBox = document.getElementById('tabBox'), cur = tabBox.firstElementChild, alt = null;
tab.addEventListener('click', function(){ var n = mk('p'); n.textContent = (alt ? 'First' : 'Second') + ' tab with enough words to count as page content here'; own(tabBox, cur); tabBox.appendChild(n); cur = n; alt = !alt; });
// A hero that swaps its reply box for a new one by itself, as flora.ai's prompt demo does.
var hero = document.getElementById('hero'), line = mk('p'), k = 0; line.style.cssText = 'height:80px;width:600px'; line.textContent = 'On it. Working in Photoshop'; hero.appendChild(line);
setInterval(function(){ var n = mk('p'); n.style.cssText = 'height:80px;width:600px'; n.textContent = 'Reply ' + (++k) + ': on it, working in Photoshop and Figma'; own(hero, line); hero.appendChild(n); line = n; }, 400);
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
  assert.ok(r.busy > 0, 'the self-running box is found first');
  assert.ok(r.states.some((s) => s.k === 'h'), 'the hover menu is kept: ' + JSON.stringify(r).slice(0, 300));
  console.log('acts app page: ok');
} finally { await browser.close(); }
