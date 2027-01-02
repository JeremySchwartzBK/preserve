// A phone menu that opens by a class on <body> which also stops the page scrolling, on a page where a sign-up pop-up
// was set aside earlier. The pop-up handling took the class off as "the pop-up's lock" the instant the menu button was
// pressed: the menu never showed, the press recorder kept nothing, and the copy's phone menu did not open (Yellowbox
// Shoes, Shopify working set, 2026-12-24). A lock the page puts on in answer to a press is the page's own; one that
// comes by itself while a pop-up is set aside is still taken off. Usage: node test-promo-lock-press.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep, unlockPromoLock, OVERLAY_SELECTORS } = await import('./lib.mjs');
const html = `<!doctype html><style>body{margin:0;min-height:3000px}body.menu-open,body.popup-lock{overflow:hidden}.drawer{display:none;position:fixed;inset:60px 0 0 0;background:#fff}body.menu-open .drawer{display:block}
#m{position:fixed;left:10px;top:10px;width:44px;height:44px}</style><body>
<div data-preserve-promo style="display:none !important;position:fixed;inset:0">Sign up</div>
<button id="m" aria-label="Menu">≡</button><div class="drawer">Shop<br>About</div>
<script>document.getElementById('m').addEventListener('click',function(){document.body.classList.toggle('menu-open')});</script></body>`;
const b = await launch();
try {
  const run = async (off) => {
    const p = await b.newPage({ viewport: { width: 390, height: 800 } }); await p.setContent(html);
    if (off) await p.evaluate(() => { window.__pvNoPressLock = 1; });
    await p.evaluate(unlockPromoLock, OVERLAY_SELECTORS.join(','));
    await p.click('#m'); await sleep(300);
    const open = await p.evaluate(() => document.body.classList.contains('menu-open') && getComputedStyle(document.querySelector('.drawer')).display === 'block');
    await p.click('#m'); await sleep(900);
    await p.evaluate(() => document.body.classList.add('popup-lock')); await sleep(300);
    const late = await p.evaluate(() => document.body.classList.contains('popup-lock'));
    await p.close(); return [open, late];
  };
  assert.deepEqual(await run(false), [true, false], 'the menu the press opened stays open; a lock that comes by itself is still taken off');
  assert.deepEqual(await run(true), [false, false], 'switched off, the menu\'s class went as the pop-up\'s lock');
  // A sign-up service's own class that lands in the same moment as a press, its pop-up set aside or not there to see
  // (Puntaloca, 2026-12-30: the desktop copy was saved with it): always the pop-up's.
  const named = async (off) => { const p = await b.newPage({ viewport: { width: 390, height: 800 } }); await p.setContent(html.replace(/<div data-preserve-promo[^\n]*\n/, '').replace("toggle('menu-open')", "add('klaviyo-prevent-body-scrolling')").replace('body.popup-lock', 'body.klaviyo-prevent-body-scrolling'));
    if (off) await p.evaluate(() => { window.__pvNoNamedLock = 1; });
    await p.evaluate(unlockPromoLock, OVERLAY_SELECTORS.join(',')); await p.click('#m'); await sleep(300);
    const r = await p.evaluate(() => getComputedStyle(document.body).overflowY); await p.close(); return r; };
  assert.deepEqual([await named(false), await named(true)], ['visible', 'hidden'], 'a lock with a sign-up service\'s name goes, whatever pressed it');
  console.log('promo lock press: ok');
} finally { await b.close(); }
