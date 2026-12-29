// A class name the page's body carries only while the page moves up, on which the header's look hangs together with
// one that says how far down it is ("body.scroll-up.beyond"): Little Cup's returned header was white on cream and 72 px
// too low in the copy (Shopify, 2026-12-28). And the class names a header is pinned with (data-pv-dir hold, Tote Label).
// Recorded on the page, written by our own stylesheet step, and played with none of the site's code.
// Usage: node test-page-direction.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { pageDirection, scrollSpy } = await import('./capture.mjs');
const { PDIR_SCRIPT, SPY_SCRIPT, DIR_SCRIPT } = await import('./build.mjs');
const { ownCss } = await import('./own-css.mjs');

const css = `body{margin:0;font:16px sans-serif}header{position:sticky;top:0;height:60px;z-index:3}header b{position:relative;top:72px;color:#fff}
body.scroll-up header b{top:0}body.scroll-down header i{opacity:0}body.scroll-up.beyond header b{color:#111}main div{height:900px;border-top:1px solid #999}`;
const site = `<!doctype html><html><head><style>${css}</style></head><body class="shop"><header><b>Menu</b><i>Cart</i></header><main><div>One</div><div>Two</div><div>Three</div><div>Four</div></main>
<script>var y0=0,c=document.body.classList;addEventListener('scroll',function(){var y=scrollY;if(y===y0)return;c.toggle('scroll-up',y<y0&&y>0);c.toggle('scroll-down',y>y0);c.toggle('beyond',y>900);y0=y},{passive:true});</script></body></html>`;
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await p.setContent(site); await sleep(200);
  await scrollSpy(p);
  await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'smooth'; });   // a page that glides (Little Cup does)
  const r = await pageDirection(p); await p.evaluate(() => document.documentElement.removeAttribute('style'));
  assert.equal(r.kept, 1, JSON.stringify(r)); assert.deepEqual(r.names.sort(), ['+scroll-up', '-scroll-down'], 'only the names that go by the way: ' + JSON.stringify(r));
  assert.equal(await p.evaluate(() => scrollY), 0, 'left at the top');
  const saved = await p.evaluate(() => { document.querySelectorAll('script').forEach((x) => x.remove()); document.body.classList.remove('scroll-up', 'scroll-down', 'beyond'); return document.documentElement.outerHTML; });
  assert.ok(/data-pv-spy=/.test(saved), 'the depth name is the scroll recorder\'s: ' + saved.slice(0, 900));
  const st = fs.mkdtempSync(path.join(os.tmpdir(), 'pvpd-')); fs.mkdirSync(path.join(st, 'a'));
  // Beside it, a bar pinned further down with other class names (the record as capture.mjs scrollDirection writes it).
  const move = { k: [{ offset: 0, transform: 'none' }, { offset: 1, transform: 'none' }], d: 50 }, held = JSON.stringify({ dn: move, up: move, y: 80, hold: { top: '0px', z: '2', on: ['stuck'], off: ['clear'] } }).replace(/"/g, '&quot;');
  const full = '<!doctype html>' + saved.replace('</style>', '#bar{height:40px;color:#fff}#bar.stuck{color:#0a0}#bar.clear{padding-top:9px}</style>').replace('<main>', `<div id="bar" class="clear" data-pv-dir="${held}">Bar</div><main>`).replace('</body>', SPY_SCRIPT + PDIR_SCRIPT + DIR_SCRIPT + '</body>');
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(st, `${l}.html`), full);
  const o = await ownCss(st); for (const [l, x] of Object.entries(o.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const v = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await v.goto('file://' + path.join(st, 'desktop.html')); await v.mouse.move(600, 500); await sleep(300);
  const look = () => v.evaluate(() => { const b = document.querySelector('header b'), c = getComputedStyle(b), g = getComputedStyle(document.querySelector('[data-pv-dir]')); return [c.color, c.top, g.color, g.paddingTop]; });
  const wheel = async (n, d) => { for (let i = 0; i < n; i++) { await v.mouse.wheel(0, d); await sleep(50); } await sleep(500); };
  const top = await look(); assert.deepEqual(top, ['rgb(255, 255, 255)', '72px', 'rgb(255, 255, 255)', '9px'], 'at the top as saved');
  // A part that fades away whole going down lets presses through while it is away (Little Cup, 2026-12-28).
  const cart = () => v.evaluate(() => { const c = getComputedStyle(document.querySelector('header i')); return [c.opacity, c.pointerEvents]; });
  assert.deepEqual(await cart(), ['1', 'auto']);
  await wheel(14, 100); assert.deepEqual(await look(), ['rgb(255, 255, 255)', '72px', 'rgb(0, 170, 0)', '0px'], 'going down: the bar in its pinned look');
  assert.deepEqual(await cart(), ['0', 'none'], 'away, and out of the way');
  await wheel(2, -100); assert.deepEqual(await look(), ['rgb(17, 17, 17)', '0px', 'rgb(0, 170, 0)', '0px'], 'going up: dark, and at the top edge');
  assert.deepEqual(await cart(), ['1', 'auto'], 'back, and it answers');
  await wheel(6, -100); assert.deepEqual((await look()).slice(0, 2), ['rgb(255, 255, 255)', '0px'], 'going up nearer the top: only what hangs on the way alone');
  await wheel(12, -100); assert.deepEqual(await look(), top, 'at the top again as saved');
  console.log('page direction: ok');
} finally { await browser.close(); }
process.exit(0);
