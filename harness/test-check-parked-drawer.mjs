// A drawer parked beside the window is not an overlay left behind (check.mjs overlaysVisible): a cart or quick-view
// drawer that is pinned, a third of the window in size, and slid out of sight with a transform until it is opened
// covers none of the window. Gaia Baby's three drawers held its copy (Shopify round 4, 2026-12-22). One that is slid
// in over the page still counts.
// Usage: node test-check-parked-drawer.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check } from './check.mjs';
const page = (open) => `<!doctype html><html><head><style>body{margin:0}main{height:2000px;background:#eee}
.drawer{position:fixed;top:0;right:0;width:45vw;height:100vh;background:#fff;transform:translateX(${open ? '0' : '100%'})}</style></head>
<body><main>Page</main><div class="drawer cart-drawer-panel">Your cart</div></body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(page(q.url.includes('open'))); }).listen(0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-drawer-'));
try {
  const base = `http://localhost:${srv.address().port}`;
  const parked = await check(`${base}/parked`, 'desktop', { refDir: dir, shotPrefix: 'a', isCopy: true });
  assert.deepEqual(parked.overlaysVisible, [], 'a drawer beside the window is not an overlay');
  const open = await check(`${base}/open`, 'desktop', { refDir: dir, shotPrefix: 'b', isCopy: true });
  assert.equal(open.overlaysVisible.length, 1, 'one over the page is: ' + JSON.stringify(open.overlaysVisible));
  console.log('ok');
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
