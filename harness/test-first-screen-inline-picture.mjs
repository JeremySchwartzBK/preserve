// A picture written into the page itself (data:) is never taken for a file on the first screen (first-screen.mjs, used
// by export-static.mjs). A big inline drawing at the top of a page was the "biggest first-screen picture": its address
// was cut down to "image/svg+xml,..." and joined to the capture's own server, both on the picture and on a preload
// line, and the check held the copy for a leftover local address (spot check 4, 2026-12-18 and again 2026-12-19).
// Usage: node test-first-screen-inline-picture.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';
import { firstScreenImages } from './first-screen.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SVG = "data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 4'%3e%3crect width='8' height='4' fill='%23246'/%3e%3c/svg%3e";
const srv = http.createServer((q, s) => { if (q.url.startsWith('/a/')) { s.writeHead(200, { 'content-type': 'image/png' }); s.end(PNG); } else { s.writeHead(200, { 'content-type': 'text/html' });
  s.end(`<!doctype html><body style="margin:0"><img id="big" src="${SVG}" style="display:block;width:800px;height:400px"><img id="small" src="a/photo.png?x=1" style="display:block;width:300px;height:150px"><div style="height:3000px"></div><img id="low" src="a/low.png"></body>`); } });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  const got = await page.evaluate(firstScreenImages);
  assert.deepEqual(got.map((f) => f.current), ['/a/photo.png?x=1'], 'only the picture that is a file, and only on the first screen: ' + JSON.stringify(got));
  assert.equal(got[0].i, 1, 'counted by its place among all pictures, the inline one included');
  assert.ok(!JSON.stringify(got).includes('svg'), 'nothing of the inline picture is left');
} finally { await browser.close(); srv.close(); }
console.log('first screen, inline picture: ok');
process.exit(0);
