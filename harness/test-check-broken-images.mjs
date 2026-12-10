// The check's count of pictures that don't draw: a picture whose "sizes" says 1 px (a theme's placeholder value on
// phones) reports a size of 0 although it loaded and draws, and is not counted (Contourkin, Shopify round 2); a
// picture whose file is missing still is. And the count of pictures with no file: a lazy picture that names its files
// only in srcset and waits off to the right of a row is not one (Escale). Usage: node test-check-broken-images.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import sharp from 'sharp';
import { launch } from './lib.mjs';
import { countBrokenImages, blankImages } from './check.mjs';

const png = await sharp({ create: { width: 165, height: 165, channels: 3, background: '#7a5' } }).png().toBuffer();
const PAGE = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">
<img id="tiny" src="/p.png" srcset="/p.png 165w" sizes="(min-width: 990px) 25vw, 1px" width="1100" height="1100" style="width:190px;height:auto">
<div style="display:flex;width:390px;overflow-x:auto"><img id="near" srcset="/p.png 165w" sizes="160px" width="160" height="160" style="flex:none"><div style="flex:none;width:3000px"></div><img id="far" loading="lazy" srcset="/p.png 165w" sizes="160px" width="160" height="160" style="flex:none"><img id="empty" loading="lazy" width="160" height="160" style="flex:none"></div>
<img id="gone" src="/missing.png" width="300" height="300" style="width:190px;height:190px"></body>`;
const srv = http.createServer((q, r) => { if (q.url === '/p.png') { r.setHeader('content-type', 'image/png'); r.end(png); } else if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end(PAGE); } else { r.statusCode = 404; r.end('no'); } }).listen(0);
const b = await launch();
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${srv.address().port}/`, { waitUntil: 'load' });
  assert.equal(await page.evaluate(() => document.getElementById('tiny').naturalWidth), 0, 'the browser reports no size for it');
  assert.equal(await page.evaluate(countBrokenImages), 2, 'the missing one and the one with no file count, the 1 px one does not');
  assert.deepEqual(await page.evaluate(`(${blankImages})().map((i) => i.id)`), ['empty'], 'a lazy srcset-only picture waiting off to the right is not blank; one with no file named is');
  console.log('check broken images: ok');
} finally { await b.close(); srv.close(); }
