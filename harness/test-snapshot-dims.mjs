// Saving the page writes a picture's pixel size on it (so a lazy picture has its shape before it loads), but never
// where that would change the picture's box: a picture the stylesheet shapes (width 100% and an aspect ratio) takes
// a height attribute as its height, which made three cards 1,920 px tall on the live page just before its reference
// picture was taken (handson2025, a stock Dawn store). Usage: node test-snapshot-dims.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import sharp from 'sharp';
import { launch } from './lib.mjs';
import { snapshotDom } from './capture.mjs';

const tall = await sharp({ create: { width: 200, height: 400, channels: 3, background: '#7a5' } }).png().toBuffer();
const PAGE = `<!doctype html><style>#shaped{display:block;width:100%;aspect-ratio:1/1;object-fit:cover}#strip{height:100%;width:auto}</style><body style="margin:0"><div style="width:300px"><img id="shaped" src="/t.png"></div>
<div style="height:100px"><img id="strip" src="/t.png"></div></body>`;
const srv = http.createServer((q, r) => { if (q.url === '/t.png') { r.setHeader('content-type', 'image/png'); r.end(tall); } else { r.setHeader('content-type', 'text/html'); r.end(PAGE); } }).listen(0);
const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(`http://localhost:${srv.address().port}/`, { waitUntil: 'load' });
  const box = (id) => page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }, id);
  assert.deepEqual(await box('shaped'), [300, 300]);
  await page.evaluate(snapshotDom);
  assert.deepEqual(await box('shaped'), [300, 300], 'the picture the stylesheet shapes keeps its box');
  assert.equal(await page.evaluate(() => document.getElementById('shaped').hasAttribute('height')), false, 'and gets no size written on it');
  assert.equal(await page.evaluate(() => document.getElementById('strip').getAttribute('data-pv-dims')), '', 'a picture sized by its own pixels still does');
  assert.deepEqual(await box('strip'), [50, 100]);
  console.log('snapshot dims: ok');
} finally { await b.close(); srv.close(); }
