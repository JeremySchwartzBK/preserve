// An entrance animation that has ended is photographed ended. A full-page photo changes the window for a moment, and a
// part whose box comes and goes with the width (shown from 992 up) started its animation again: Labaton's top bar was
// photographed faded out under the site's own stylesheet, and the copy was held for "own stylesheet mismatch" over a
// stylesheet that was right (custom-built sites, round 2, 2026-12-22).
// Usage: node test-own-css-entrance-ended.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { shots } from './own-css.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-ent-'));
fs.writeFileSync(path.join(dir, 'desktop.html'), `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>
body{margin:0;background:#fff}.bar{display:none}@media (min-width:992px){.bar{display:block}}
.inner{height:40px;background:rgb(200,0,0);animation:.9s ease 0s 1 normal forwards in}
@keyframes in{from{opacity:0;transform:translateY(-100%)}to{opacity:1;transform:none}}
main{height:3000px}</style></head><body><div class="bar"><div class="inner"></div></div><main></main></body></html>`);
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/html'); r.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r));
try {
  const s = await shots(`http://127.0.0.1:${srv.address().port}`, 'desktop', 'desktop.html');
  const png = PNG.sync.read(s.rest), i = (20 * png.width + 700) * 4;
  assert.deepEqual([...png.data.slice(i, i + 3)], [200, 0, 0], 'the bar as it ends up, not part way into its entrance');
  console.log('own-css entrance ended: ok');
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
