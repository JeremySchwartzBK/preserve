// A file a server answers with no content type is saved as the bytes it sent (capture.mjs asBytes). The browser
// hands such a file over read as words, so every byte past the first 128 grew to two or three: New York Cares'
// headline font (2026-12-23) was saved 41,984 -> 66,095 bytes, broken, and the copy's headline fell back to a serif.
// Usage: node test-capture-untyped-bytes.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { launch } from './lib.mjs';
import { asBytes } from './capture.mjs';

// (A real font: the browser reads a file it can't use as bytes; one it uses, it hands over as words.)
const BIN = fs.readFileSync(new URL('../platform/fonts/inter.woff2', import.meta.url));
// (A menu's stylesheet, asked for ahead of time and put in the page only when the pointer gets there.)
const CSS = '.menu{display:grid}';
const srv = http.createServer((q, r) => {
  if (q.url === '/f.bin') { r.writeHead(200, { 'content-length': BIN.length, 'x-content-type-options': 'nosniff' }); r.end(BIN); return; }
  if (q.url === '/t.bin') { r.writeHead(200, { 'content-type': 'font/woff2', 'content-length': BIN.length }); r.end(BIN); return; }
  if (/^\/menu\.css/.test(q.url)) { r.writeHead(200, { 'content-type': 'text/css', 'content-encoding': 'gzip', 'cache-control': 'max-age=600' }); r.end(zlib.gzipSync(CSS)); return; }
  if (q.url === '/ahead') { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><link rel="prefetch" as="style" href="/menu.css"><p>c</p>'); return; }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(`<!doctype html><style>@font-face{font-family:X;src:url(/f.bin)}@font-face{font-family:Y;src:url(/t.bin)}</style><p style="font-family:X">a</p><p style="font-family:Y">b</p>`);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
try {
  const p = await b.newPage(); const got = {};
  p.on('response', async (r) => { const n = r.url().split('/').pop(); if (!/\.bin$/.test(n)) return; const raw = await r.body(); got[n] = { raw, kept: await asBytes(p, r, raw) }; });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  assert.ok(got['f.bin'] && got['t.bin'], 'both files seen');
  assert.ok(BIN.equals(got['f.bin'].kept), `the untyped file is kept as its bytes (${got['f.bin'].kept.length} of ${BIN.length}; the browser gave ${got['f.bin'].raw.length})`);
  assert.ok(BIN.equals(got['t.bin'].kept), 'a typed file is kept as it came');
  assert.equal(got['t.bin'].kept, got['t.bin'].raw, 'and is not fetched again');
  assert.notEqual(got['f.bin'].raw.length, BIN.length, 'the browser still hands this file over changed (else this test proves nothing)');
  // A prefetched file comes with nothing in it (Almada's menu stylesheet, 2027-01-02): fetched again, other platforms.
  const ahead = async (platform) => {
    const was = process.env.PRESERVE_PLATFORM; if (platform) process.env.PRESERVE_PLATFORM = platform; else delete process.env.PRESERVE_PLATFORM;
    const q = await b.newPage(); let out = null;
    q.on('response', async (r) => { if (!/menu\.css/.test(r.url())) return; const raw = await r.body().catch(() => null); if (raw) out = { raw: raw.length, kept: String(await asBytes(q, r, raw)) }; });
    await q.goto(`http://127.0.0.1:${srv.address().port}/ahead`, { waitUntil: 'load' }); await q.waitForTimeout(1500); await q.close();
    if (was === undefined) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = was;
    return out;
  };
  const a = await ahead('shopify');
  assert.equal(a?.raw, 0, 'the browser still hands a prefetched file over empty (else this test proves nothing)');
  assert.equal(a.kept, CSS, 'a prefetched stylesheet is saved whole');
  assert.equal((await ahead(''))?.kept, '', 'a Squarespace capture is as before');
  console.log('ok: a file with no content type is saved as its bytes, and a prefetched one whole');
} finally { await b.close(); srv.close(); }
