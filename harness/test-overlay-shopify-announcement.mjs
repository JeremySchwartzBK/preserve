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
  // The room under a header that stays in view, a set number for the bar and the header together, goes down with the
  // bar (Premiata, 2026-12-29). A page whose own code takes the room in, or whose room is not the header's, is left.
  const { barRoom } = await import('./capture.mjs');
  const room = async (pad, js = '') => { await page.setContent(`<style>body{margin:0}</style><div id="h" style="position:fixed;top:0;left:0;right:0;z-index:5;background:#fff"><div id="shopify-section-announcement" class="shopify-section" style="height:42px">Free shipping</div><div style="height:62px"><a href="/">Shop</a></div></div>
<main style="margin-top:40px;padding-top:${pad}px"><div style="height:2000px">Hero</div></main><script>${js}</script>`);
    const by = await barRoom(page); return [by, await page.evaluate(() => getComputedStyle(document.querySelector('main')).marginTop + ' ' + getComputedStyle(document.querySelector('#shopify-section-announcement')).display)]; };
  assert.deepEqual(await room(67), [42, '-2px block'], 'the page starts higher by the bar');
  assert.deepEqual(await room(300), [0, '40px block'], 'room that is not the header\'s stays');
  assert.deepEqual(await room(64, "addEventListener('resize',()=>{document.querySelector('main').style.paddingTop=document.getElementById('h').offsetHeight-40+'px'})"), [0, '40px block'], 'a page that sees to it itself stays');
  console.log('overlay shopify announcement: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await browser.close(); }
process.exit(0);
