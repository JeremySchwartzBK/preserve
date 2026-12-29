// An empty web component laid over a product card that says it shows nothing (aria-hidden, absolute, as Shopify's
// <storefront-view-event> that reports a card being seen) is not photographed: the photo was a picture of the card
// under it, and set in the card's flow it made every card twice as tall (Glacier PC Gaming, Shopify working set,
// 2026-12-23). An empty component that sits in the page's flow is still photographed (it may draw in a closed tree).
// Usage: node test-capture-unseen-marker.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'shopify';
const { chromium } = await import('playwright');
const { shadowStills } = await import('./capture.mjs');

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await p.setContent(`<!doctype html><style>body{margin:0}.card{position:relative;width:240px;height:500px;background:#eee}
view-event{position:absolute;inset:0;pointer-events:none}app-box{display:block;width:300px;height:60px}</style>
<div class="card"><view-event id="marker" aria-hidden="true"></view-event><img alt="" width="240" height="300"><p>Keycaps</p></div>
<app-box id="inpage"></app-box>
<script>customElements.define('view-event', class extends HTMLElement {});
customElements.define('app-box', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'closed' }).innerHTML = '<button>Search</button>'; } });</script>`);
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'stills-'));
    await shadowStills(p, out, 'desktop', {});
    const marked = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-still]')].map((e) => e.id));
    await p.close(); fs.rmSync(out, { recursive: true, force: true }); return marked;
  };
  assert.deepEqual(await run(), ['inpage'], 'the marker over the card is left as the empty element it is; the component in the page is photographed');
  // (stillNotBare leaves an empty element without a shadow root alone as well, so both are off here.)
  assert.deepEqual(await run('stillNotMarker,stillNotBare'), ['marker', 'inpage'], 'the old behaviour photographs the marker too');
  delete process.env.PRESERVE_OFF;
  console.log('capture unseen marker: ok');
} finally { await browser.close(); }
