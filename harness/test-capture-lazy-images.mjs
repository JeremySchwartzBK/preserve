// A picture the browser puts off (loading="lazy") and never reaches, because it sits further along a sideways row, is
// fetched at capture, so the copy has its file (Alias Mae's product rows, first Shopify round 2026-12-09).
// Usage: node test-capture-lazy-images.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { loadLazyImages, loadMarksAgain, frameLoadMarks } from './capture.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const asked = [];
const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/p')) { asked.push(q.url); r.writeHead(200, { 'content-type': 'image/png' }); return r.end(PNG); }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(`<!doctype html><style>body{margin:0}.row{display:flex;overflow-x:auto;width:800px}.row>div{flex:0 0 400px;height:300px}img{width:400px;height:300px}</style>
<div class="row">${Array.from({ length: 30 }, (_, i) => `<div><img loading="lazy" src="/p${i}.png" width="400" height="300"></div>`).join('')}</div>
<img id="none" loading="lazy" width="10" height="10"><img id="eager" src="/p-eager.png">`);
}).listen(0);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 1000, height: 700 } });
await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
await p.waitForTimeout(500);
const before = asked.filter((u) => /\/p\d+\.png/.test(u)).length;
assert.ok(before < 30, `the browser alone leaves the far pictures unfetched (${before} of 30)`);
const res = await loadLazyImages(p);
assert.equal(res.asked, 30 - before); assert.equal(res.loaded, res.asked);
assert.equal(asked.filter((u) => /\/p\d+\.png/.test(u)).length, 30, 'every picture in the row is fetched');
assert.equal(await p.evaluate(() => [...document.querySelectorAll('.row img')].every((i) => i.getAttribute('loading') === 'lazy' && i.naturalWidth > 0)), true, 'and the page still says lazy');
// A loaded picture whose "is-loading" mark was written back by an undone press says "loaded" once more, and the site's
// own code takes the mark off it and its frame (Girlfriend's phone menu); one that never loaded keeps it.
const marks = await p.evaluate(`(() => {
  document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG' && e.target.classList.contains('is-loading')) { e.target.classList.remove('is-loading'); e.target.parentElement.classList.remove('is-loading'); } }, true);
  const a = document.querySelector('.row img'), b = document.getElementById('none'); Object.defineProperty(a, 'naturalWidth', { value: 40 });
  a.className = b.className = 'is-loading'; a.parentElement.className = 'is-loading';
  return [(${loadMarksAgain})(), a.className, a.parentElement.className, b.className]; })()`);
assert.deepEqual(marks, [1, '', '', 'is-loading']);
// A picture never asked for (in a shut menu) keeps its frame "loading": the frame takes the word of its like that has
// loaded (Cober, 2026-12-30). One of another kind, one with no file and a spinner with no picture stay as they are.
const frames = await p.evaluate(`(() => {
  document.body.innerHTML = '<div class="media main loaded"><img class="m loaded" src="/p1.png"></div><div class="shut" style="display:none"><div class="media main loading"><img class="m" loading="lazy" src="/p-later.png"></div><div class="media main loading"><img class="m"></div></div><div class="card loading"><img src="/p2.png"></div><div class="media main loading">wait</div>';
  Object.defineProperty(document.querySelector('img'), 'naturalWidth', { value: 40 }); Object.defineProperty(document.querySelector('img'), 'complete', { value: true });
  const n = (${frameLoadMarks})(); return [n, ...[...document.querySelectorAll('.shut div, body > .card, body > .main:last-child')].map((e) => e.className + '|' + (e.querySelector('img')?.className ?? '-'))]; })()`);
assert.deepEqual(frames, [1, 'media main loaded|m loaded', 'media main loading|m', 'card loading|', 'media main loading|-']);
await browser.close(); srv.close();
console.log('capture-lazy-images: ok');
