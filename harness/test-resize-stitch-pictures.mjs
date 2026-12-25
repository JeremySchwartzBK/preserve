// A picture that has only just come into the window is waited for before its screen of the stitched whole-page picture
// is taken (resize.mjs stitchedShot, "photoDecodeSync"): Penny Skateboards' copy opened at 1024 wide was photographed
// with one promo picture blank, the same copy resized to that width showed it, and the copy was held for differing
// from itself (Shopify round 5, 2026-12-25). Here a lazy picture six screens down arrives 1.2 s after it comes into the window; the old
// photo, taken 350 ms after the jump, has a white hole there. The pictures' own marking is put back after.
// Usage: node test-resize-stitch-pictures.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { stitchedShot } = await import('./resize.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;background:#fff}section{height:800px}img{display:block;width:600px;height:400px;margin:0 auto}</style></head><body>
<section></section><section></section><section></section><section></section><section></section><section></section><section><img id="p" loading="lazy" decoding="async" src="https://site.test/dark.png" width="600" height="400"></section><section></section>
<script>new IntersectionObserver(function(es){if(es.some(function(e){return e.isIntersecting}))window.pvIn()}).observe(document.getElementById("p"));</script></body></html>`;
const DARK = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#000000' } }).png().toBuffer();

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1 });
    let seen; const inView = new Promise((r) => { seen = r; });
    await ctx.exposeBinding('pvIn', () => seen());
    await ctx.route('https://site.test/dark.png', async (r) => { await inView; await sleep(1200); await r.fulfill({ contentType: 'image/png', body: DARK }).catch(() => {}); });
    await ctx.route('https://site.test/', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(300);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pvstitch-')), 'full.png');
    await stitchedShot(page, f);
    const mark = await page.evaluate(() => document.getElementById('p').getAttribute('decoding'));
    await ctx.close(); delete process.env.PRESERVE_OFF;
    const { data } = await sharp(f).extract({ left: 500, top: 5000, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    return { px: data[0], mark };
  };
  const a = await run();
  assert.ok(a.px < 12, 'the picture is in the photo: ' + JSON.stringify(a));
  assert.equal(a.mark, 'async', 'and its own marking is back');
  const b = await run('photoDecodeSync');
  assert.ok(b.px > 240, 'switch off: photographed before the picture arrived (the old behaviour): ' + JSON.stringify(b));
  console.log('resize stitch pictures: ok');
} finally { await browser.close(); }
process.exit(0);
