// The first screen's biggest picture gets a preload line (atf.mjs), unless it is written into the page itself (a data:
// address): that one was cut down to "image/svg+xml,…", the export took it for a file of the capture's own server, and
// the quality check held two templates for the leftover address (spot check 4, 2026-12-18). Made-up page.
// Usage: node test-atf-data-hero.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { optimizeFirstScreen } from './atf.mjs';

const svg = "data:image/svg+xml,%3csvg width='20' height='20' xmlns='http://www.w3.org/2000/svg'%3e%3cpath fill='%23a86' d='M0 0h20v20H0z'/%3e%3c/svg%3e";
const page = (src) => `<!doctype html><html><head><title>t</title></head><body style="margin:0"><img src="${src}" style="display:block;width:900px;height:500px"><p>Words</p></body></html>`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvatf-')), v = path.join(dir, 'variants', 'frozen-opt');
fs.mkdirSync(v, { recursive: true });
fs.writeFileSync(path.join(v, 'desktop.html'), page(svg));
fs.writeFileSync(path.join(v, 'mobile.html'), page('/frozen-opt/hero.svg'));
fs.writeFileSync(path.join(v, 'hero.svg'), decodeURIComponent(svg.split(',')[1]));
const srv = http.createServer((q, r) => {
  const f = path.join(dir, 'variants', decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': f.endsWith('.svg') ? 'image/svg+xml' : 'text/html' }); r.end(fs.readFileSync(f));
}).listen(0);
await new Promise((o) => srv.once('listening', o));
await optimizeFirstScreen(`http://127.0.0.1:${srv.address().port}`, dir, 'frozen-opt', { 'desktop.html': ['desktop'], 'mobile.html': ['mobile'] });
srv.close();
const d = fs.readFileSync(path.join(v, 'desktop.html'), 'utf8'), m = fs.readFileSync(path.join(v, 'mobile.html'), 'utf8');
assert.ok(!/<link rel="preload" as="image"/.test(d), 'no preload line for a picture written into the page: ' + (d.match(/<link rel="preload" as="image"[^>]*>/) || [''])[0].slice(0, 120));
assert.ok(!/href="image\/svg/.test(d), 'and no cut-down address');
assert.ok(/<link rel="preload" as="image" fetchpriority="high" href="\/frozen-opt\/hero\.svg"/.test(m), 'a picture in a file still gets its preload line: ' + (m.match(/<link rel="preload"[^>]*>/g) || []).join(' ').slice(0, 300));
console.log('atf data hero: ok');
process.exit(0);
