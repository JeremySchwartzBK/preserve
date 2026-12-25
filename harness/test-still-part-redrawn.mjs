// A widget the site draws anew once the page scrolls (Harvey, a custom build, 2026-12-25): the part marked for its
// photo is no longer in the page when its turn comes, and reading its place stopped the whole capture with "Cannot
// read properties of null". The step now passes over a part that has gone and photographs the rest.
// Usage: node test-still-part-redrawn.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { shadowStills } = await import('./capture.mjs');

const html = `<!doctype html><html><head><style>body{margin:0}.sp{height:1500px}my-reel{display:block;height:300px}</style></head><body>
<my-reel id="a"></my-reel><div class="sp"></div><my-reel id="b"></my-reel><div class="sp"></div>
<script>customElements.define('my-reel', class extends HTMLElement { connectedCallback() { if (this.shadowRoot) return; const r = this.attachShadow({ mode: 'open' }); r.innerHTML = '<div style="height:300px;background:rgb(0,160,0)"></div>'; } });
var done = false; addEventListener('scroll', function () { if (done || scrollY < 100) return; done = true; var b = document.getElementById('b'), n = document.createElement('my-reel'); n.id = 'b2'; b.replaceWith(n); });</script></body></html>`;
const b = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-still-'));
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.setContent(html);
  const info = {};
  await shadowStills(p, out, 'desktop', info);
  assert.ok(info.shadowStills && info.shadowStills['desktop-0.png'], 'the widget still in the page was photographed: ' + JSON.stringify(info.shadowStills));
  assert.ok(!info.shadowStills['desktop-1.png'], 'the one drawn anew was passed over');
  console.log('still part redrawn: ok');
} finally { await b.close(); fs.rmSync(out, { recursive: true, force: true }); }
