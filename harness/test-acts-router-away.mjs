// A site whose own router changes pages in place (a Next.js link or button: the click is the router's, and a moment
// later, once the other page's data has come, the whole page and the address change with no new document). The
// recorder pressed such a button and the capture saved the other page as the copy: Altos Labs' home came out as its
// Featured page (custom-site round 0, 2026-12-21). The router is sent back, the press is left out as one that goes to
// another page, and the page the recorder leaves is the home page again. A menu on the same page is still kept.
// Usage: node test-acts-router-away.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const PAGE = `<!doctype html><html><head><title>Home</title></head><body style="margin:0;font:16px sans-serif"><style>
header{height:60px;display:flex;gap:20px;align-items:center;padding:0 12px;background:#eee}
#menu{position:absolute;top:60px;left:0;width:300px;background:#333;color:#fff;padding:20px;display:none}#menu.show{display:block}
</style><header><button id="more" aria-expanded="false">More</button><button id="upd">Updates</button></header>
<div id="menu">About<br>Careers<br>Contact</div><main id="main" style="height:1600px;padding:16px"><h1>Home page</h1><p>Our mission is to do good work, with enough words to count as the page itself.</p></main>
<script src="https://app.test/app.js"></script></body></html>`;
const APP = `var more = document.getElementById('more'), menu = document.getElementById('menu'), main = document.getElementById('main'), home = main.innerHTML;
more.addEventListener('click', function(){ var o = menu.className !== 'show'; menu.className = o ? 'show' : ''; more.setAttribute('aria-expanded', String(o)); });
function show(p){ if (p === '/featured') { main.innerHTML = '<h1>Featured</h1><p>Stay up to date with every update we post here.</p>'; document.title = 'Featured'; } else { main.innerHTML = home; document.title = 'Home'; } }
document.getElementById('upd').addEventListener('click', function(e){ e.preventDefault(); setTimeout(function(){ show('/featured'); history.pushState({}, '', '/featured?category=updates'); }, 1500); });
addEventListener('popstate', function(){ show(location.pathname); });`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(LISTEN_INIT);
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await ctx.route('https://app.test/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: APP }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await page.waitForTimeout(500);
  const rec = await recordInteractions(page, 'desktop');
  const at = await page.evaluate(() => ({ path: location.pathname, h1: document.querySelector('h1').textContent }));
  assert.deepEqual(at, { path: '/', h1: 'Home page' }, 'the recorder leaves the home page: ' + JSON.stringify(rec));
  assert.ok(!rec.error, 'no error: ' + rec.error);
  assert.ok((rec.skipped || {})['goes to another page'] >= 1, 'the router press is left out: ' + JSON.stringify(rec.skipped));
  assert.equal(rec.kept, 1, 'the menu is still kept: ' + JSON.stringify(rec));
  console.log('acts router away: ok');
} finally { await browser.close(); }
process.exit(0);
