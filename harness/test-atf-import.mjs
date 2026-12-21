// A site stylesheet that pulls in its fonts with @import (Google Fonts, as many hand-built sites do) keeps them when
// the first-screen pass writes the rules it needs into the page. The pass joined every sheet's rules into one <style>,
// so an @import from the second sheet landed after other rules, where browsers ignore it: the font never loaded and
// the copy fell back to a plain font (New York Cares, custom-site round 0, 2026-12-21). Imports now lead the style.
// Usage: node test-atf-import.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { optimizeFirstScreen } from './atf.mjs';
import { launch } from './lib.mjs';

const page = `<!doctype html><html><head><title>t</title><link rel="stylesheet" href="/frozen-opt/a.css"><link rel="stylesheet" href="/frozen-opt/b.css"></head>
<body style="margin:0"><h1 class="t">Words in the site's own font</h1><p>More words</p></body></html>`;
const files = {
  'a.css': 'h1{margin:0 0 20px}p{color:#333}',
  'b.css': '@import url("/frozen-opt/fonts.css?family=Test+Face:wght@400;700&display=swap");\nbody{font-family:"Test Face",sans-serif}.t{font-size:40px}',
  'fonts.css': '@font-face{font-family:"Test Face";src:local("Arial");font-weight:400}',
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvatf-')), v = path.join(dir, 'variants', 'frozen-opt');
fs.mkdirSync(v, { recursive: true });
for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(v, f), page);
for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(v, f), t);
const srv = http.createServer((q, r) => {
  const f = path.join(dir, 'variants', decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(fs.readFileSync(f));
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
await optimizeFirstScreen(base, dir, 'frozen-opt', { 'desktop.html': ['desktop'], 'mobile.html': ['mobile'] });
const d = fs.readFileSync(path.join(v, 'desktop.html'), 'utf8');
const crit = (d.match(/<style id="preserve-critical">([\s\S]*?)<\/style>/) || [])[1] || '';
assert.ok(crit.startsWith('@import'), 'the @import leads the written style: ' + crit.slice(0, 160));
assert.equal((crit.match(/@import/g) || []).length, 1, 'once');
// In a browser, with the full stylesheets kept from loading, the written style alone still brings the font rule in.
const b = await launch();
try {
  const p = await b.newPage();
  await p.route('**/a.css', (r) => r.abort()); await p.route('**/b.css', (r) => r.abort());
  await p.goto(base + '/frozen-opt/desktop.html');
  const got = await p.evaluate(() => { const s = document.getElementById('preserve-critical').sheet; const r = s.cssRules[0]; return r instanceof CSSImportRule && !!r.styleSheet && [...r.styleSheet.cssRules].some((x) => x instanceof CSSFontFaceRule); });
  assert.ok(got, 'the import is read and holds the font rule');
} finally { await b.close(); srv.close(); }
console.log('atf import: ok');
process.exit(0);
