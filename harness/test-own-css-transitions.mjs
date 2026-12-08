// Our own stylesheet's check photographs a page that has settled. A full-page photo resizes the window for a moment, so
// sizes written with the window width change, and words with a transition were caught part way through, at a different
// point in each photo: Back Bipoc's hover list read 2-4% apart between two photos of the same copy (gap row 128).
// Here a heading sized by window width, with a slow transition, must photograph exactly like the same heading without
// one. Usage: node test-own-css-transitions.mjs
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { shots } from './own-css.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoct-'));
const page = (t) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#8a7f73}
h1{font:700 min(7vw + 1rem, 9rem)/0.9 sans-serif;letter-spacing:.01em;color:#f9a35c;margin:40px 20px;transition:${t}}
.tall{height:2400px}</style></head><body><div class="tall"></div>
<h1>Indigenous-owned</h1><h1>Sustainable</h1><div class="tall"></div></body></html>`;
fs.writeFileSync(path.join(dir, 'slow.html'), page('3s linear'));
fs.writeFileSync(path.join(dir, 'none.html'), page('none'));
const srv = http.createServer((q, s) => { const f = path.join(dir, path.basename(q.url.split('?')[0])); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': 'text/html' }); s.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
try {
  for (const layout of ['desktop', 'mobile']) {
    const a = await shots(base, layout, 'slow.html'), b = await shots(base, layout, 'none.html');
    assert.ok(a.rest.equals(b.rest), `${layout}: a heading with a transition photographs like one without`);
    for (const w in b.widths) assert.ok(a.widths[w].equals(b.widths[w]), `${layout} at ${w}: a heading with a transition photographs like one without`);
  }
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log('own-css photographs settled pages: ok');
process.exit(0);
