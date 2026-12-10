// A page with dozens of small controls (wish-list buttons on every product card) still gets its phone menu button
// tried: the limit on how many controls are tried is applied after those at the top of the page are put first, not
// while they are collected. Goondiwindi Cotton's copy had no working phone menu (Shopify measuring batch e,
// 2026-12-10). Every platform but Squarespace for now: there the recorder behaves as before.
// Usage: node test-acts-many-controls.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px sans-serif}
.head{display:flex;align-items:center;justify-content:space-between;height:58px;padding:0 8px;background:#fff}
.head button{width:44px;height:44px;border:0;background:#ddd}.logo{display:block;width:160px;height:40px;background:#333;color:#fff;text-align:center;line-height:40px}
.hero{height:600px;background:#c33}.hero.b{background:#36c}
.drawer{position:fixed;left:-345px;top:0;width:343px;height:100%;background:#fff;transition:left .2s;z-index:10}
.nav-open .drawer{left:0}.drawer .x{position:absolute;right:8px;top:8px;width:44px;height:44px;background:#eee;display:block}
.drawer p{margin:70px 20px 0}.gap{height:900px}</style></head><body>
<div class="head" id="head"><button id="burger" class="nav-toggle" aria-label="Menu"></button><a class="logo" href="/home">Shop</a><span style="width:44px"></span></div>
<div class="drawer" id="drawer"><a class="x" href="#" aria-label="Close menu"></a><p>Home</p><p>Shop</p><p>About</p></div>
<div class="hero" id="hero"></div><div class="gap"></div>${'<div class="wish" style="height:40px;margin:8px;background:#eee">Save</div>'.repeat(12)}
<script src="https://plugin.test/theme.js"></script></body></html>`;
const THEME = `document.querySelectorAll('.wish').forEach(function (w) { w.addEventListener('click', function () {}); });
document.getElementById('head').addEventListener('click', function (e) { if (e.target.closest('#burger')) document.body.classList.add('nav-open'); });
document.getElementById('drawer').addEventListener('click', function (e) { if (e.target.closest('.x')) { e.preventDefault(); document.body.classList.remove('nav-open'); } });
setInterval(function () { document.getElementById('hero').classList.toggle('b'); }, 2300);`;

const browser = await launch();
const run = async (platform) => {
  if (platform) process.env.PRESERVE_PLATFORM = platform; else delete process.env.PRESERVE_PLATFORM;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://plugin.test/theme.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile', { maxCand: 4, budgetMs: 25000 });
  const open = await page.evaluate(() => document.body.classList.contains('nav-open'));
  await ctx.close();
  return { rec, open };
};
const was = process.env.PRESERVE_PLATFORM;
try {
  const shop = await run('shopify');
  assert.ok(shop.rec.states.some((x) => /nav-toggle/.test(x.what)), 'the menu button is recorded: ' + JSON.stringify(shop.rec).slice(0, 600));
  assert.equal(shop.open, false, 'the page is left with its menu shut');
  const other = await run('');
  assert.ok(!other.rec.states.some((x) => /nav-toggle/.test(x.what)), 'unchanged on Squarespace for now');
  console.log('acts many controls: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await browser.close(); }
process.exit(0);
