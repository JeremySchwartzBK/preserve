// A Klaviyo sign-up form a store places in its own page stays; only Klaviyo's pop-ups are left out. The first Shopify
// rules named every Klaviyo form as a pop-up, so the newsletter form in Vino Disco's footer was taken out of the copy
// (a heading with nothing under it), and because the same list hides those parts in the pictures of the live page,
// no check saw the difference. The Landmark Project lost a 600 by 490 px sign-up block the same way.
// (Shopify round 5, 2026-12-26).
// Usage: node test-promos-klaviyo-inline.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
process.env.PRESERVE_OFF = '';
const { launch, markPromos, OVERLAY_SELECTORS } = await import('./lib.mjs');
process.env.PRESERVE_OFF = 'klaviyoInlineStays';
const old = await import('./lib.mjs?klaviyo-off');
process.env.PRESERVE_OFF = '';

const form = (id, words) => `<div id="${id}" class="klaviyo-form-X klaviyo-form"><div class="needsclick kl-private-reset-css-Xuajs1"><form class="needsclick klaviyo-form kl-private-reset-css-Xuajs1" style="display:flex"><span>${words}</span><input type="email" placeholder="Enter your email"><button type="button">Subscribe</button></form></div></div>`;
const html = `<!doctype html><body style="margin:0"><main style="height:1600px"><h1>Store</h1></main>
<footer><h2>subscribe to our newsletter</h2>${form('inline', 'Sign up for our newsletter')}</footer>
<div id="fly" class="needsclick kl-private-reset-css-Xuajs1" style="position:fixed;right:20px;bottom:20px;width:320px;height:200px;z-index:9000;background:#fff">${form('pinned', 'Get 10% off')}</div>
<div id="dlg" role="dialog" aria-modal="true" class="needsclick kl-private-reset-css-Xuajs1" style="position:fixed;inset:0;z-index:90000;background:rgba(20,20,20,.6)">${form('window', 'GET 15% OFF')}</div></body>`;

const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(200);
  const hit = (sels) => page.evaluate((sel) => ['inline', 'pinned', 'window'].map((id) => +!!document.getElementById(id).closest(sel)).join(''), sels.join(','));
  assert.equal(await hit(OVERLAY_SELECTORS), '001', 'by name alone only the window-sized pop-up is a pop-up; the form in the page is not');
  assert.equal(await hit(old.OVERLAY_SELECTORS), '111', 'with the rule off every Klaviyo form is named, as before');
  await page.evaluate(markPromos);
  const marked = await page.evaluate(() => ['inline', 'pinned', 'window'].map((id) => +!!document.getElementById(id).closest('[data-preserve-promo]')).join(''));
  assert.equal(marked[0], '0', 'the form in the page\'s flow is not marked as a pop-up');
  assert.equal(marked[1], '1', 'a Klaviyo form pinned over the page is marked');
  console.log('klaviyo inline form stays: ok');
} finally { await b.close(); }
