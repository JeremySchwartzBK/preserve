// A passing server error is never saved as the copy (spot check 4, 2026-12-18: Squarespace answered the desktop layout's
// request with its "503 Service Unavailable" page for a moment, and that page became the Preserve). The page is asked
// for again after a wait; a site that keeps answering with an error stops the capture with the reason.
// Usage: node test-capture-error-page.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { capture } from './capture.mjs';

process.env.PRESERVE_ERROR_WAITS = '300,300,300';
let hits = 0, down = false, plain = false;
const srv = http.createServer((q, r) => {
  if (q.url !== '/') { r.writeHead(404); return r.end(); }
  hits++;
  if (plain) { r.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' }); return r.end('This server only accepts other requests.'); }
  // The first answer (the desktop layout's) is the error page; so is every answer while the site is "down".
  if (hits === 1 || down) { r.writeHead(503, { 'content-type': 'text/html' }); return r.end('<!doctype html><title>503</title><h1>503 Service Unavailable</h1><p>Please visit the status page.</p>'); }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end('<!doctype html><title>Home</title><meta name="viewport" content="width=device-width"><h1>Welcome home</h1><p>The real page.</p>');
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const url = `http://127.0.0.1:${srv.address().port}/`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pverr-'));
const { info } = await capture(url, out);
for (const l of ['desktop', 'mobile']) { const h = fs.readFileSync(path.join(out, `rendered-${l}.html`), 'utf8'); assert.ok(/Welcome home/.test(h) && !/Service Unavailable/.test(h), `${l}: the real page is saved, not the error page`); }
assert.deepEqual(info.errorReload, { desktop: { tries: 1, status: 200 } }, 'only the layout that got the error is asked for again: ' + JSON.stringify(info.errorReload));
assert.equal(info.status, 200);
down = true;
const out2 = fs.mkdtempSync(path.join(os.tmpdir(), 'pverr-'));
await assert.rejects(() => capture(url, out2), /answered with an error \(503\)/, 'a site that stays down stops the capture');
assert.ok(!fs.existsSync(path.join(out2, 'rendered-desktop.html')), 'and nothing is saved as its page');
// Nor is an answer that is no web page (Little Amps Coffee, 2026-12-30: a network's one line of text became the copy).
down = false; plain = true;
const out3 = fs.mkdtempSync(path.join(os.tmpdir(), 'pverr-'));
await assert.rejects(() => capture(url, out3), /not a web page \(text\/plain, 405\)/, 'one line of text stops the capture');
assert.ok(!fs.existsSync(path.join(out3, 'rendered-desktop.html')), 'and is not saved as the page');
srv.close();
console.log('capture-error-page: ok');
process.exit(0);
