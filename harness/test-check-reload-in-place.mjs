// A copy whose own script changes its address in place (history.replaceState) has not reloaded (check.mjs counts loads
// of a new document only): Oscar Health's copy was failed as "keeps reloading itself" (custom-built sites, held-back
// set, 2026-12-25). A page that loads itself again still counts. PRESERVE_OFF=reloadsByLoad   Usage: node test-check-reload-in-place.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
const { check } = await import('./check.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rl-'));
fs.mkdirSync(path.join(dir, 'c'), { recursive: true });
fs.writeFileSync(path.join(dir, 'c', 'again.html'), '<!doctype html><html><body><h1>Hello</h1><script>if(!sessionStorage.r){sessionStorage.r=1;location.reload()}</script></body></html>');
fs.writeFileSync(path.join(dir, 'c', 'desktop.html'), '<!doctype html><html><body><h1>Hello</h1><script>history.replaceState({key:"a1"},"")</script></body></html>');
const srv = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { 'content-type': 'text/html' }); r.end(fs.readFileSync(f)); } else { r.writeHead(404); r.end(); } });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
try {
  const url = `http://127.0.0.1:${srv.address().port}/c/desktop.html`;
  const on = await check(url, 'desktop', { refDir: dir, shotPrefix: path.join(dir, 'a'), isCopy: true });
  assert.ok(!/reloading itself/.test(on.loadError || ''), `an address changed in place is no reload: ${on.loadError}`);
  const real = await check(url.replace('desktop.html', 'again.html'), 'desktop', { refDir: dir, shotPrefix: path.join(dir, 'c'), isCopy: true });
  assert.match(real.loadError || '', /reloading itself/, 'a page that loads itself again still counts');
  process.env.PRESERVE_OFF = 'reloadsByLoad';
  const off = await check(url, 'desktop', { refDir: dir, shotPrefix: path.join(dir, 'b'), isCopy: true });
  assert.match(off.loadError || '', /reloading itself/, 'switched off: counted as before');
  console.log('check reload in place: ok');
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
