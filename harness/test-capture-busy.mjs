// A part a script fills from another address of its own site, when the site answers "busy" (503) to that request, is
// not saved empty: the layout is loaded again, once (capture.mjs "busyReload"). Valesco's phone layout lost a row of
// five panels this way (2026-12-15).
// Usage: node test-capture-busy.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { capture } from './capture.mjs';

const hits = { panels: 0 };
const srv = http.createServer((q, r) => {
  // The second request for the panels (the phone layout's first) is refused; every other one is answered.
  if (q.url.startsWith('/panels')) { hits.panels++; if (hits.panels === 2) { r.writeHead(503); return r.end('busy'); } r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<div class="panel">One</div><div class="panel">Two</div>'); }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(`<!doctype html><title>Home</title><meta name="viewport" content="width=device-width"><h1>Home</h1><div id="row"></div>
<script>fetch('/panels').then(function(r){if(!r.ok)throw new Error('Network response was not ok: '+r.status);return r.text()}).then(function(t){document.getElementById('row').innerHTML=t});</script>`);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvbusy-'));
const { info } = await capture(`http://127.0.0.1:${srv.address().port}/`, out);
for (const l of ['desktop', 'mobile']) assert.equal((fs.readFileSync(path.join(out, `rendered-${l}.html`), 'utf8').match(/class="panel"/g) || []).length, 2, `${l}: the row is saved filled`);
assert.deepEqual(info.busyReload, { mobile: { asked: 1, still: 0 } }, 'only the layout that was refused is loaded again: ' + JSON.stringify(info.busyReload));
srv.close();
console.log('capture-busy: ok');
process.exit(0);
