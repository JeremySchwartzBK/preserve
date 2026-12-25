// While a whole-page photo is taken, pictures are decoded as they are drawn, and their own marking is put back after
// (lib.mjs fullPageShot, "photoDecodeSync"). A picture marked decoding="async" could be left out of so tall a photo:
// Penny Skateboards' phone copy was held for one blank promo picture that every visitor sees (Shopify round 5,
// 2026-12-25). The race itself cannot be staged, so the test watches the marking: "sync" during the photo, the page's
// own value (or none) after it. Rule off and Squarespace: nothing is touched.
// Usage: node test-photo-decode-sync.mjs
import assert from 'node:assert/strict';
const { launch, fullPageShot } = await import('./lib.mjs');
const PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const SITE = `<!doctype html><html><body style="margin:0"><img id="a" decoding="async" src="${PX}" style="display:block;width:300px;height:1500px">
<img id="b" src="${PX}" style="display:block;width:300px;height:1500px"><img id="c" decoding="sync" src="${PX}" style="display:block;width:300px;height:300px"></body></html>`;
const browser = await launch();
try {
  const run = async (platform, off) => {
    if (platform) process.env.PRESERVE_PLATFORM = platform; else delete process.env.PRESERVE_PLATFORM;
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
    await page.setContent(SITE);
    await page.evaluate(() => { window.__seen = []; new MutationObserver((ms) => { for (const m of ms) window.__seen.push(m.target.id + '=' + m.target.getAttribute('decoding')); }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['decoding'] }); });
    const png = await fullPageShot(page, {});
    const r = await page.evaluate(() => ({ seen: window.__seen, now: ['a', 'b', 'c'].map((i) => document.getElementById(i).getAttribute('decoding')) }));
    await page.close(); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF;
    return { ...r, bytes: png.length };
  };
  const a = await run('shopify');
  assert.ok(a.seen.includes('a=sync') && a.seen.includes('b=sync'), 'pictures are decoded as drawn during the photo: ' + JSON.stringify(a));
  assert.deepEqual(a.now, ['async', null, 'sync'], 'each picture has its own marking back after the photo');
  assert.ok(a.bytes > 500, 'a photo was taken');
  const b = await run('shopify', 'photoDecodeSync');
  assert.deepEqual([b.seen, b.now], [[], ['async', null, 'sync']], 'switch off: nothing is touched');
  const c = await run(null);
  assert.deepEqual([c.seen, c.now], [[], ['async', null, 'sync']], 'Squarespace: nothing is touched');
  console.log('photo decode sync: ok');
} finally { await browser.close(); }
process.exit(0);
