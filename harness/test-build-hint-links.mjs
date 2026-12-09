// Hints to the browser about the live site are left out of the copy: connections, pages to fetch or draw ahead, a file
// to compress against (it named a stylesheet, whose file then stayed beside ours: Contourkin, Shopify round 1), the
// store's commerce manifest. Links the page shows something with stay. Usage: node test-build-hint-links.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { buildVariant } from './build.mjs';

const page = `<!doctype html><html><head><title>t</title>
<link rel="preconnect" href="https://cdn.example.com"><link rel="dns-prefetch" href="https://cdn.example.com">
<link rel="prefetch" href="/next.js"><link rel="prerender" href="/collections/all">
<link rel="compression-dictionary" href="/cdn/shop/t/1/assets/about.css" crossorigin="anonymous">
<link rel="ucp" href="/.well-known/ucp" version="2026-08-25">
<link rel="icon" href="/favicon.png"><link rel="license" href="/license">
</head><body><p>hello</p></body></html>`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-hints-'));
for (const f of ['rendered-desktop.html', 'rendered-mobile.html']) fs.writeFileSync(path.join(dir, f), page);
fs.writeFileSync(path.join(dir, 'manifest.json'), '{}');
buildVariant(dir, 'frozen-opt', { hosts: new Set(), siteHost: 'example.com' });
for (const f of ['desktop.html', 'mobile.html']) {
  const built = fs.readFileSync(path.join(dir, 'variants', 'frozen-opt', f), 'utf8');
  for (const rel of ['preconnect', 'dns-prefetch', 'prefetch', 'prerender', 'compression-dictionary', 'ucp']) assert.ok(!new RegExp(`rel="${rel}"`).test(built), `${f}: ${rel} is left out`);
  assert.ok(/rel="icon"/.test(built) && /rel="license"/.test(built), `${f}: the icon and licence links stay`);
  assert.ok(/hello/.test(built));
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('build hint links: ok');
