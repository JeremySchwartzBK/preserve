// A pop-up that locks the page takes its lock with it (lib.mjs unlockPromoLock): Attentive's text sign-up on Lindsay
// Letters writes overflow hidden, position absolute and inset 0 on <html> and <body> ten seconds after arrival, and
// the phone page could not scroll for the whole capture. With the pop-up open the lock comes off, at once when it is
// already there and by itself when the pop-up opens later; a lock with no pop-up (the store's own quick view) stays.
// Usage: node test-promo-lock.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
// The app pop-up names are in the list on other platforms only; the platform is read when lib.mjs loads.
process.env.PRESERVE_PLATFORM = 'shopify';
const { unlockPromoLock, OVERLAY_SELECTORS, hideOverlays } = await import('./lib.mjs');

const sel = OVERLAY_SELECTORS.join(',');
const html = `<!doctype html><html><head><style>body{margin:0}main{display:block;height:5000px;background:linear-gradient(#fff,#888)}</style></head><body><main>Hi</main></body></html>`;
const lock = () => { for (const e of [document.documentElement, document.body]) e.style.cssText += ';overflow:hidden;position:absolute;inset:0px'; document.body.style.height = 'unset'; };
const popup = () => { const d = document.createElement('div'); d.id = 'attentive_overlay'; d.style.cssText = 'position:fixed;left:0;bottom:0;width:100vw;height:0'; d.innerHTML = '<iframe id="attentive_creative" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>'; document.body.appendChild(d); };
const canScroll = async (p) => { await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(50); const y = await p.evaluate(() => scrollY); await p.evaluate(() => scrollTo(0, 0)); return y === 600; };
const b = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const p = await b.newPage({ viewport: { width: 390, height: 664 } });

  // Already open and locked when capture looks.
  await p.setContent(html);
  await p.evaluate(() => { document.documentElement.style.setProperty('--header-height', '67px'); });
  await p.evaluate(popup); await p.evaluate(lock);
  assert.equal(await canScroll(p), false, 'the pop-up locks the page');
  assert.ok(await p.evaluate(unlockPromoLock, sel) >= 2, 'lock properties taken off');
  assert.equal(await canScroll(p), true, 'the page scrolls again');
  assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue('--header-height')), '67px', 'the site’s other styles stay');

  // Opens later: undone when it opens.
  await p.setContent(html);
  assert.equal(await p.evaluate(unlockPromoLock, sel), 0, 'nothing to do yet');
  await p.evaluate(popup); await p.evaluate(lock); await p.waitForTimeout(100);
  assert.equal(await canScroll(p), true, 'a later pop-up’s lock is undone by itself');

  // The store's own lock with no pop-up open stays.
  await p.setContent(html);
  await p.evaluate(unlockPromoLock, sel);
  await p.evaluate(lock); await p.waitForTimeout(100);
  assert.equal(await canScroll(p), false, 'a lock without a pop-up is left alone');
  // ... also when a pop-up is in the page but closed (no size).
  await p.evaluate(() => { const d = document.createElement('div'); d.id = 'attentive_overlay'; d.style.cssText = 'position:fixed;left:0;bottom:0;width:100vw;height:0'; document.body.appendChild(d); document.body.style.height = 'unset'; });
  await p.waitForTimeout(100);
  assert.equal(await canScroll(p), false, 'a closed pop-up does not unlock the page');
  // The check's look at the live page takes the lock off too (hideOverlays): a locked live page is photographed one
  // window tall and the copy, which scrolls, read as half different at other widths (Lindsay Letters, 2026-12-21).
  await p.setContent(html);
  await p.evaluate(popup); await p.evaluate(lock);
  await hideOverlays(p);
  assert.equal(await canScroll(p), true, 'the check sees the live page unlocked');
  // The lock as a class of the pop-up's own (Klaviyo): the class goes when the pop-up is open, now or later, and the
  // store's other classes stay; without a pop-up it stays.
  const html2 = html.replace('<style>', '<style>.app-prevent-body-scrolling{overflow:hidden}').replace('<body>', '<body class="template-index light">');
  const locked = (p) => p.evaluate(() => document.body.className);
  await p.setContent(html2);
  await p.evaluate(popup); await p.evaluate(() => document.body.classList.add('app-prevent-body-scrolling'));
  assert.equal(await p.evaluate(unlockPromoLock, sel), 1, 'the lock class is taken off');
  assert.equal((await locked(p)).split(/\s+/).sort().join(' '), 'light template-index', 'and only that class');
  await p.setContent(html2);
  await p.evaluate(unlockPromoLock, sel);
  await p.evaluate(popup); await p.evaluate(() => document.body.classList.add('app-prevent-body-scrolling')); await p.waitForTimeout(100);
  assert.ok(!/prevent/.test(await locked(p)), 'a later pop-up’s lock class is undone by itself');
  await p.setContent(html2);
  await p.evaluate(unlockPromoLock, sel);
  await p.evaluate(() => document.body.classList.add('app-prevent-body-scrolling')); await p.waitForTimeout(100);
  assert.ok(/prevent/.test(await locked(p)), 'a lock class without a pop-up is left alone');
  // A lock that pins the body where the page stood (class: position fixed; inline top: -<scroll>px), on a body the
  // theme places itself: with only the class gone the whole page was drawn that far up and both the reference picture
  // and the copy opened on the footer (Little Big Bikes, 2026-12-22). The leftover goes and the page is back where
  // the lock found it.
  const html3 = html.replace('<style>', '<style>body{position:relative}.scroll-y-off{position:fixed!important;left:0;right:0;overflow:hidden}').replace('<body>', '<body class="template-index">');
  await p.setContent(html3);
  await p.evaluate(unlockPromoLock, sel);
  await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(50);
  await p.evaluate(popup); await p.evaluate(() => { const y = scrollY; document.body.style.top = -y + 'px'; document.body.classList.add('scroll-y-off'); }); await p.waitForTimeout(150);
  const st = await p.evaluate(() => [document.body.className, document.body.style.top, Math.round(scrollY), Math.round(document.body.getBoundingClientRect().top + scrollY)]);
  assert.deepEqual(st, ['template-index', '', 700, 0], 'the pin and its offset both go, the page stands where it stood: ' + JSON.stringify(st));
  console.log('ok');
} finally { await b.close(); }
