// A first-screen picture that takes its size on the page from the picture itself keeps the note that sizes it
// (first-screen.mjs ownSizedPictures, used by export-static.mjs). Offered in several widths with sizes="90vw", the
// browser counts it as 90vw wide whatever file it picks; given one file and no note it is as wide as its file. A
// theme's hero photo stood 324 px wide in a 360 px window on the live page and 366 px, past the page's right edge,
// in the copy (DLG International Trading, Shopify held-back stores, 2026-12-22). A picture the page's rules size
// is not one of these and is treated as before.
// Usage: node test-first-screen-own-sized.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import http from 'node:http';
import sharp from 'sharp';
import { launch } from './lib.mjs';
import { firstScreenImages, ownSizedPictures } from './first-screen.mjs';
const png = (w) => sharp({ create: { width: w, height: w / 2, channels: 3, background: '#246' } }).png().toBuffer();
const files = { '/a/s.png': await png(400), '/a/l.png': await png(800) };
const img = (id, extra, style) => `<img id="${id}" src="/a/l.png" ${extra} style="display:block;${style}">`;
const LIST = 'srcset="/a/s.png 400w, /a/l.png 800w" sizes="(max-width: 600px) 90vw, 50vw"';
const page = (own, ruled) => `<!doctype html><body style="margin:0"><div style="width:fit-content;max-width:100%">${img('own', own, 'width:auto;max-width:100%;height:auto')}</div>${img('ruled', ruled, 'width:300px;height:150px')}</body>`;
let body = page(LIST, LIST);
const srv = http.createServer((q, s) => { const f = files[q.url.split('?')[0]]; if (f) { s.writeHead(200, { 'content-type': 'image/png' }); s.end(f); } else { s.writeHead(200, { 'content-type': 'text/html' }); s.end(body); } });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto(url, { waitUntil: 'load' });
  const widths = () => p.evaluate(() => ['own', 'ruled'].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().width)));
  assert.deepEqual(await widths(), [500, 300], 'the made-up page: half the window by its note');
  const list = await p.evaluate(firstScreenImages);
  assert.deepEqual(list.map((f) => [f.current, f.w]), [['/a/l.png', 800], ['/a/s.png', 400]]);
  const own = await p.evaluate(ownSizedPictures, list);
  assert.deepEqual(own, [0], 'only the picture sized by itself');
  assert.deepEqual(await widths(), [500, 300], 'and the page is left as it was');
  assert.equal(await p.evaluate(() => document.getElementById('own').getAttribute('sizes')), '(max-width: 600px) 90vw, 50vw');
  // As the export then writes them: one file each, the note kept on the first.
  body = page('srcset="/a/l.png 800w" sizes="(max-width: 600px) 90vw, 50vw"', '');
  await p.goto(url, { waitUntil: 'load' });
  assert.deepEqual(await widths(), [500, 300], 'the copy at the capture width');
  await p.setViewportSize({ width: 500, height: 700 }); await p.goto(url, { waitUntil: 'load' });
  assert.deepEqual(await widths(), [450, 300], 'and in a narrower window, nine tenths of it');
  body = page('', '');
  await p.goto(url, { waitUntil: 'load' });
  assert.deepEqual(await widths(), [500, 300], 'without the note it fills its box (what the copy did)');
  // Offered by sharpness: an 800 px file marked 2x is 400 px wide (Occam's logo, 2026-12-27).
  const X = 'srcset="/a/s.png 1x, /a/l.png 2x"';
  body = page(X, X);
  const sharpPage = await (await browser.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 })).newPage();
  await sharpPage.goto(url, { waitUntil: 'load' });
  const xs = () => sharpPage.evaluate(() => ['own', 'ruled'].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().width)));
  assert.deepEqual(await xs(), [400, 300], 'the made-up page: half the file');
  const xl = await sharpPage.evaluate(firstScreenImages);
  assert.deepEqual(xl.map((f) => [f.current, f.w, f.x]), [['/a/l.png', 0, 2], ['/a/l.png', 0, 2]]);
  assert.deepEqual(await sharpPage.evaluate(ownSizedPictures, xl), [0], 'only the picture sized by itself');
  body = page('srcset="/a/l.png 2x"', ''); await sharpPage.goto(url, { waitUntil: 'load' });
  assert.deepEqual(await xs(), [400, 300], 'the copy, one file with its sharpness kept');
  body = page('', ''); await sharpPage.goto(url, { waitUntil: 'load' });
  assert.deepEqual(await xs(), [800, 300], 'without it, as wide as the file (what the copy did)');
} finally { await browser.close(); srv.close(); }
console.log('first screen, own-sized picture: ok');
process.exit(0);
