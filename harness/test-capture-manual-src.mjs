// A picture whose address waits under another "data-...src" name (Symmetry's data-manual-src / data-manual-srcset)
// and that the theme had not loaded by the time of the snapshot gets its file: fifteen pictures on Goondiwindi
// Cotton had none and were blank on phones (Shopify measuring K15). Not on Squarespace, where only data-src and
// data-image are read. Usage: node test-capture-manual-src.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { loadPlaceholders } = await import('./capture.mjs');
const { launch } = await import('./lib.mjs');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PAGE = `<!doctype html><body style="margin:0">
<div style="width:300px"><img id="a" class="theme-img" data-manual-src="/cdn/a_600x.jpg" data-manual-srcset="/cdn/a_300x.jpg 300w, /cdn/a_600x.jpg 600w, /cdn/a_1200x.jpg 1200w" style="width:100%;height:100px"></div>
<img id="b" data-lazy-src="//site.test/cdn/b.jpg" style="width:200px;height:100px">
<img id="c" data-video-src="not an address" style="width:200px;height:100px">
<img id="d" src="/cdn/d.jpg" data-manual-src="/cdn/d_big.jpg" style="width:200px;height:100px"></body>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  const asked = [];
  await page.route('https://site.test/**', (r) => { const u = new URL(r.request().url()); if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: PAGE }); asked.push(u.pathname); return r.fulfill({ contentType: 'image/png', body: PNG }); });
  await page.goto('https://site.test/'); asked.length = 0;
  const res = await loadPlaceholders(page);
  assert.deepEqual(res, { tried: 2, loaded: 2 }, JSON.stringify(res));
  assert.deepEqual(asked.sort(), ['/cdn/a_300x.jpg', '/cdn/b.jpg'], 'the size that fits its box, and a plain address; one that has its picture is left alone');
  assert.equal(await page.evaluate(() => document.getElementById('a').getAttribute('sizes')), '300px');
  console.log('capture manual src: ok');
} finally { await browser.close(); }
