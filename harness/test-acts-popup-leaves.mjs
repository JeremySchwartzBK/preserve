// A marketing pop-up that takes itself out of the page at the first tap anywhere (Klaviyo's sign-up form closes on a
// tap outside it) is not content the press replaced: the phone menu button, the first control tried, is still
// recorded. Fjallraven Australia's copy had no working phone menu (Shopify measuring batch e, 2026-12-10). Every
// platform but Squarespace for now: there the recorder behaves as before. Its drawer also holds a currency picker
// called "popout__toggle" ahead of its close button: the button that says "close" is the one pressed to shut it.
// Usage: node test-acts-popup-leaves.mjs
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
<div class="drawer" id="drawer"><button class="popout__toggle" id="cur" style="position:absolute;left:8px;top:8px;width:60px;height:44px">AUD</button><div id="picker" style="display:none;position:absolute;inset:0;background:#fff;z-index:2">Australia New Zealand</div><a class="x" href="#" aria-label="Close menu"></a><p>Home</p><p>Shop</p><p>About</p></div>
<div role="dialog" class="needsclick kl-private-reset-css-Xuajs1" id="pop" style="position:fixed;left:20px;top:200px;width:350px;height:300px;background:#fff;z-index:20">Join our list and get ten percent off your first order with us today</div>
<div class="hero" id="hero"></div><div class="gap"></div>
<script src="https://plugin.test/theme.js"></script></body></html>`;
const THEME = `document.getElementById('head').addEventListener('click', function (e) { if (e.target.closest('#burger')) document.body.classList.add('nav-open'); });
document.getElementById('drawer').addEventListener('click', function (e) { if (e.target.closest('.x')) { e.preventDefault(); document.body.classList.remove('nav-open'); } });
document.getElementById('cur').addEventListener('click', function () { document.getElementById('picker').style.display = 'block'; });
document.addEventListener('click', function (e) { var p = document.getElementById('pop'); if (p && !p.contains(e.target)) p.remove(); }, true);`;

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
  assert.ok(!shop.rec.skipped['replaces part of the page'], 'the pop-up leaving is not counted: ' + JSON.stringify(shop.rec.skipped));
  assert.ok(shop.rec.states[0].u.close, 'closed by its close button: ' + JSON.stringify(shop.rec.states[0].u));
  assert.equal(shop.open, false, 'the page is left with its menu shut');
  const other = await run('');
  assert.equal(other.rec.kept, 0, 'unchanged on Squarespace for now: ' + JSON.stringify(other.rec));
  console.log('acts popup leaves: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await browser.close(); }
process.exit(0);
