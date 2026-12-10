// A phone menu button inside a header whose wrapper listens for its clicks is pressed itself (not the wrapper's
// middle, where the logo "goes to another page"), and the drawer it opens counts as closed when the page is back as
// it was, even though a slideshow behind it has moved on: the close button inside a drawer that was in the page all
// along is found. Little Howdy, Detour Coffee and Tote Label had no working phone menu in their copies (first Shopify
// round, 2026-12-09). Every platform but Squarespace for now: on other platforms the recorder behaves as before.
// Usage: node test-acts-phone-menu-box.mjs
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
<div class="hero" id="hero"></div><div class="gap"></div>
<script src="https://plugin.test/theme.js"></script></body></html>`;
const THEME = `document.getElementById('head').addEventListener('click', function (e) { if (e.target.closest('#burger')) document.body.classList.add('nav-open'); });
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
  const rec = await recordInteractions(page, 'mobile');
  const open = await page.evaluate(() => document.body.classList.contains('nav-open'));
  await ctx.close();
  return { rec, open };
};
const was = process.env.PRESERVE_PLATFORM;
try {
  const shop = await run('shopify');
  assert.equal(shop.rec.kept, 1, 'the menu button is recorded: ' + JSON.stringify(shop.rec));
  assert.match(shop.rec.states[0].what, /nav-toggle/);
  assert.ok(shop.rec.states[0].u.close != null, 'closed by the "x" inside the drawer: ' + JSON.stringify(shop.rec.states[0].u));
  assert.ok(!shop.rec.skipped['goes to another page'], 'the header box itself is not pressed');
  assert.equal(shop.open, false, 'the page is left with its menu shut');
  const other = await run('');
  assert.equal(other.rec.kept, 0, 'unchanged on other platforms for now: ' + JSON.stringify(other.rec));
  assert.equal(other.rec.skipped['goes to another page'], 1);
  console.log('acts phone menu box: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await browser.close(); }
process.exit(0);
