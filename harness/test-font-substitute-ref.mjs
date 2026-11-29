// The checks hold the copy to the live page drawn in the copy's substitute fonts (lib.mjs fontSwapsFor and
// routeFontSwaps, used by gate.mjs, layout.mjs and resize.mjs): which font a Preserve shows is the owner's choice in the
// Fonts step, so an Adobe or licensed font drawn in its substitute isn't a fault (Not Work Related and Mei Wen See, Nov 29
// showcase re-run). Here the "live" page's font and the copy's substitute set a line at different widths: measured
// plainly, the block is a different width; measured with the substitute in place, it matches.
// Usage: node test-font-substitute-ref.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launch, fontSwapsFor } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const owner = fs.readFileSync(path.join(here, '../platform/fonts/newsreader.woff2'));
const subFile = path.join(here, '../platform/fonts/inter.woff2');
const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fsub-'));
fs.mkdirSync(path.join(siteDir, 'fonts-google'));
fs.copyFileSync(subFile, path.join(siteDir, 'fonts-google', 'sub.woff2'));
const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/kit/owner.woff2')) { r.writeHead(200, { 'content-type': 'font/woff2' }); return r.end(owner); }
  if (q.url.startsWith('/sub.woff2')) { r.writeHead(200, { 'content-type': 'font/woff2' }); return r.end(fs.readFileSync(subFile)); }
  const file = q.url.includes('copy') ? '/sub.woff2' : '/kit/owner.woff2?v=3';
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(`<!doctype html><title>Home</title><style>@font-face{font-family:F;src:url(${file}) format('woff2')}body{margin:0}
section{width:700px;padding:40px}#block-intro{font:400 34px/1.2 F;display:inline-block;white-space:nowrap}</style>
<section data-section-id="s1"><div id="block-intro" class="sqs-block"><p>A multidisciplinary designer making books</p></div></section>`);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const u = `http://127.0.0.1:${srv.address().port}`;
fs.writeFileSync(path.join(siteDir, 'fonts-google.json'), JSON.stringify({ fonts: { [`${u}/kit/owner.woff2?v=1`]: { family: 'Inter', file: 'sub.woff2', lookalike_for: 'owner', adobe: true } } }));
const swaps = fontSwapsFor(siteDir);
assert.equal(Object.keys(swaps).length, 1, 'the substitute is found');
const b = await launch();
const copy = await probeLayout(b, `${u}/copy`, { isCopy: true });
const plain = await probeLayout(b, `${u}/live`);
const swapped = await probeLayout(b, `${u}/live`, { fontSwaps: swaps });
await b.close(); srv.close(); fs.rmSync(siteDir, { recursive: true, force: true });
const w = (m) => m.blocks['block-intro']?.box?.w;
assert.ok(Math.abs(w(plain) - w(copy)) > 20, `the owner's font and the substitute set the line at different widths (${w(plain)} vs ${w(copy)})`);
assert.ok(Math.abs(w(swapped) - w(copy)) <= 1, `with the substitute in place the live page matches (${w(swapped)} vs ${w(copy)})`);
assert.deepEqual(compareLayout(swapped, copy)['part-size-differs'], []);
console.log('font-substitute-ref: ok');
process.exit(0);
