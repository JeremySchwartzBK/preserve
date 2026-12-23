// A page that empties its own window a moment after it loads, every time our browser opens it (a store's "no
// inspecting" script that takes an automated browser for a developer's tools). The window is then at no address and
// has no title; the guard that looked for a changed title never fired, an empty page was saved, the check compared
// blank with blank, and the copy came out "ready" (thestonefly.com, Shopify held-back stores, 2026-12-22). The capture
// stops with the reason instead; nothing is saved as the copy. Usage: node test-capture-emptied.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { capture } from './capture.mjs';

const srv = http.createServer((q, r) => {
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(`<!doctype html><title>Shop</title><meta name="viewport" content="width=device-width"><h1>Fly fishing gear</h1><p>${'Rods, reels and flies. '.repeat(80)}</p><script>setTimeout(function(){location.replace('about:blank')},300)</script>`);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvempty-'));
let err = null;
try { await capture(`http://127.0.0.1:${srv.address().port}/`, out); } catch (e) { err = e; }
srv.close();
assert.ok(err, 'the capture stops');
assert.match(String(err.message), /emptied itself in our browser/, String(err && err.message));
console.log('capture-emptied: ok');
process.exit(0);
