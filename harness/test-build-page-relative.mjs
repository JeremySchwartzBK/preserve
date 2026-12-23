// Addresses written relative to the page, or to a <base href>, name the live page's folder; the copy's page sits in
// another folder, so the build makes them full addresses on the live site, which are then placed like any other.
// Anduril (2026-12-23): its only stylesheet, "assets/css/style.css" under <base href="/">, was asked for at
// /frozen-opt/assets/css/... and the whole page came out unstyled. Usage: node test-build-page-relative.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { buildVariant } from './build.mjs';

const head = (base) => `<!doctype html><html><head><title>t</title>${base}
<link rel="stylesheet" href="assets/css/style.css"><link rel="stylesheet" href="/root.css">
</head><body><img src="img/a.png" srcset="img/a.png 1x, img/a2.png 2x"><img src="https://cdn.example.net/b.png">
<a href="about">About</a><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></body></html>`;
for (const [base, at, folder] of [['<base href="/">', 'https://example.com/work/page', ''], ['', 'https://example.com/work/page', 'work/']]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rel-'));
  for (const f of ['rendered-desktop.html', 'rendered-mobile.html']) fs.writeFileSync(path.join(dir, f), head(base));
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
  fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: at, finalUrl: at }));
  buildVariant(dir, 'frozen-opt', { hosts: new Set(['cdn.example.net']), siteHost: 'example.com' });
  const built = fs.readFileSync(path.join(dir, 'variants', 'frozen-opt', 'desktop.html'), 'utf8');
  assert.ok(built.includes(`href="/${folder}assets/css/style.css"`), `stylesheet from the page's folder (${base || 'no base'}): ${built.match(/<link[^>]*style\.css[^>]*>/)?.[0]}`);
  assert.ok(built.includes('href="/root.css"'), 'a root address stays');
  assert.ok(built.includes(`src="/${folder}img/a.png"`) && built.includes(`/${folder}img/a2.png 2x`), 'pictures and their sizes too');
  assert.ok(built.includes('/frozen-opt/x/cdn.example.net/b.png'), 'other hosts are placed as before');
  assert.ok(built.includes('data:image/gif'), 'inline pictures stay');
  assert.ok(!/<base/.test(built), 'the base is gone');
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('build page-relative addresses: ok');
