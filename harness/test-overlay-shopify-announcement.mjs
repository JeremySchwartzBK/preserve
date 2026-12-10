// Shopify announcement bars are dropped from a copy like Squarespace's. A section named for announcements counts
// when it is not one of the page template's own sections: Fjallraven Australia's fixed #shopify-section-announcement
// and Spence's "...__announcement" in its header group stayed in their copies (Shopify round 2, 2026-12-10). A
// section of the page's own template that happens to be called an announcement is content and stays.
// Usage: node test-overlay-shopify-announcement.mjs
import assert from 'node:assert/strict';
const was = process.env.PRESERVE_PLATFORM; process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, OVERLAY_SELECTORS } = await import('./lib.mjs');
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<div id="shopify-section-announcement" class="shopify-section">Free shipping</div>
<div id="shopify-section-sections--28385811530033__announcement" class="shopify-section shopify-section-group-group-header page-announcement">Sale</div>
<div id="shopify-section-sections--1__header" class="shopify-section shopify-section-group-header-group">Header</div>
<div id="shopify-section-template--27534592868688__announcement_x1" class="shopify-section">Our news</div>`);
  const hit = await page.evaluate((sel) => [...document.querySelectorAll('.shopify-section')].map((e) => e.matches(sel)), OVERLAY_SELECTORS.join(','));
  assert.deepEqual(hit, [true, true, false, false]);
  console.log('overlay shopify announcement: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await browser.close(); }
process.exit(0);
