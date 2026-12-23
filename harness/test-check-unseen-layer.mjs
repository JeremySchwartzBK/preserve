// A pinned layer nobody can see or touch is not an overlay left behind (check.mjs overlaysVisible): the backdrop of a
// site's own closed window, inside a holder with opacity 0 and letting taps through, the same on the live page, held
// myUbiquity's copy (clean test of never-seen Webflow sites, 2026-12-23). One that takes taps, see-through holder or
// not, still counts, and so does one in a holder that shows.
// Usage: node test-check-unseen-layer.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check } from './check.mjs';
const page = (kind) => `<!doctype html><html><head><style>body{margin:0}main{height:2000px;background:#eee}
.modal{position:fixed;inset:0;display:flex;opacity:${kind === 'shown' ? 1 : 0};pointer-events:${kind === 'taps' ? 'auto' : 'none'}}
.modal__back{position:fixed;inset:0}</style></head>
<body><main>Page</main><address class="modal"><div class="modal__back"></div><div class="modal__box">Write to us</div></address></body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(page(q.url.slice(1))); }).listen(0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-unseen-'));
try {
  const base = `http://localhost:${srv.address().port}`;
  const run = async (k, p) => (await check(`${base}/${k}`, 'desktop', { refDir: dir, shotPrefix: p, isCopy: true })).overlaysVisible;
  assert.deepEqual(await run('closed', 'a'), [], 'a backdrop in a see-through holder that lets taps through');
  assert.ok((await run('taps', 'b')).length >= 1, 'one that takes taps counts');
  assert.ok((await run('shown', 'c')).length >= 1, 'one in a holder that shows counts');
  process.env.PRESERVE_OFF = 'overlaySeeThrough';
  assert.ok((await run('closed', 'd')).length >= 1, 'with the switch off, as before');
  console.log('ok');
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
