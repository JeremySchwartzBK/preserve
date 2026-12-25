// A recent Chromium asks picture hosts for JPEG XL first, hosts that have it send it, and the copy then holds
// pictures that Firefox, Edge and older Chrome cannot draw (97 of Yellowbox's, Shopify working set, 2026-12-25).
// Our browser is started with the format off: it does not ask for it. With PRESERVE_OFF=noJxl it asks as the
// browser's own version does (older ones never asked, so only "does not ask" is tested with the rule on).
// Usage: node test-launch-no-jxl.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
let accept = '';
const srv = http.createServer((q, r) => { if (q.url.startsWith('/i')) { accept = q.headers.accept || ''; r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'text/html' }); r.end('<img src="/i.png">'); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
try {
  const p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForTimeout(400);
  assert.ok(accept.length > 0, 'the picture was asked for');
  assert.ok(!/image\/jxl/.test(accept), `JPEG XL is not asked for: ${accept}`);
  console.log('launch no jxl: ok');
} finally { await b.close(); srv.close(); }
