// A theme that fades its text in again each time a part comes into the window: the whole-page picture, taken a
// screen at a time 350 ms after each jump, caught the live page's text half faded where the copy (entrances play
// once) showed it whole, and the pages read as different down the page (Little Big Bikes, Shopify working set,
// 2026-12-23). Each screen now waits for such an entrance to end. Usage: node test-resize-stitch-entrances.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { stitchedShot } = await import('./resize.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;background:#fff}section{height:800px}
.card{width:600px;height:400px;margin:0 auto;background:#000;opacity:0;transition:opacity 1.4s steps(1,end)}.card.in{opacity:1}</style></head><body>
<section></section><section><div class="card"></div></section><section></section>
<script>new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('in',e.isIntersecting)})}).observe(document.querySelector('.card'));</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1 });
    await page.setContent(SITE); await sleep(300);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pvstitch-')), 'full.png');
    await stitchedShot(page, f); await page.close();
    const { data } = await sharp(f).extract({ left: 500, top: 1000, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    return data[0];
  };
  const a = await run();
  assert.ok(a < 12, 'the card is photographed with its entrance ended: ' + a);
  const b = await run('stitchWaitsEntrances');
  assert.ok(b > 60, 'without the wait it is caught part way in (the old behaviour): ' + b);
  delete process.env.PRESERVE_OFF;
  console.log('resize stitch entrances: ok');
} finally { await browser.close(); }
