// The preview-note test picks a link a visitor would leave the page by. A link inside a part the copy opens when
// pressed (a header's search link in its own opener, which brings up the search bar as on the live page) is not
// one: the copy was held for "a link navigated away" on a link that had rightly opened the search bar instead
// (Tenn Travel, Shopify working set, 2026-12-22). The next plain link is tested.
// Usage: node test-check-note-not-opener.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check } from './check.mjs';
const html = `<!doctype html><html><head><style>body{margin:0;font:18px sans-serif}main{height:1500px}a{display:block;padding:20px}</style></head>
<body><main-header><opener-el data-pv-at="1"><a href="/search">Search</a></opener-el></main-header><main><a href="/pages/about">About</a></main></body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(html); }).listen(0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-note-'));
try {
  const base = `http://localhost:${srv.address().port}`;
  const on = await check(`${base}/`, 'desktop', { refDir: dir, shotPrefix: 'a', isCopy: true });
  assert.equal(on.replicaProbe, '/pages/about', 'the opener\'s link is passed over: ' + on.replicaProbe);
  process.env.PRESERVE_OFF = 'noteNotOnOpeners';
  const off = await check(`${base}/`, 'desktop', { refDir: dir, shotPrefix: 'b', isCopy: true });
  assert.equal(off.replicaProbe, '/search', 'rule off: as before: ' + off.replicaProbe);
  console.log('ok');
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
