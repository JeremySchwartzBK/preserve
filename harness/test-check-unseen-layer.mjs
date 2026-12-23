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
.modal__back{position:fixed;inset:0;background:rgba(0,0,0,.4)}
.drawer{position:fixed;inset:0;z-index:100;pointer-events:none}.drawer__back{position:absolute;inset:0;pointer-events:none}
.drawer__inner{position:absolute;top:0;bottom:0;right:0;width:340px;background:#1c1f1f;color:#fff;pointer-events:auto;transform:translateX(${/^open/.test(kind) ? 0 : 510}px)}
.drawer.wide .drawer__inner{width:70%}</style></head>
<body><main>Page</main>${/^(drawer|open)/.test(kind) ? `<div class="drawer${kind === 'openwide' ? ' wide' : ''}"><div class="drawer__back"></div><div class="drawer__inner"><a href="/a">About</a></div></div>` : `<address class="modal"><div class="modal__back"></div><div class="modal__box">Write to us</div></address>`}</body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(page(q.url.slice(1))); }).listen(0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-unseen-'));
try {
  const base = `http://localhost:${srv.address().port}`;
  const run = async (k, p) => (await check(`${base}/${k}`, 'desktop', { refDir: dir, shotPrefix: p, isCopy: true })).overlaysVisible;
  assert.deepEqual(await run('closed', 'a'), [], 'a backdrop in a see-through holder that lets taps through');
  assert.ok((await run('taps', 'b')).length >= 1, 'one that takes taps counts');
  assert.ok((await run('shown', 'c')).length >= 1, 'one in a holder that shows counts');
  // An empty holder that lets taps through covers only what its parts show in the window (a closed menu drawer).
  assert.deepEqual(await run('drawer', 'e'), [], 'a clear holder whose panel is parked beside the window');
  assert.deepEqual(await run('open', 'f'), [], 'its panel open over a third of the window or less');
  assert.ok((await run('openwide', 'h')).length >= 1, 'its panel open over most of the window counts');
  process.env.PRESERVE_OFF = 'overlayEmptyHolder';
  assert.ok((await run('drawer', 'g')).length >= 1, 'with the switch off, as before');
  process.env.PRESERVE_OFF = 'overlaySeeThrough';
  assert.ok((await run('closed', 'd')).length >= 1, 'with the switch off, as before');
  console.log('ok');
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
