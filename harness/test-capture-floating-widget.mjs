// A web-component widget pinned to the window (a chat bubble, an app's floating button) is not photographed into the
// page: its box is see-through, so the photo was a screen-sized picture of the first screen, put after the footer
// (Element Matcha's <shopify-chat>, first Shopify round 2026-12-09). One that sits in the page is still photographed.
// Usage: node test-capture-floating-widget.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { shadowStills } from './capture.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await p.setContent(`<!doctype html><style>body{margin:0}</style><h1>Shop</h1><shop-search id="inpage"></shop-search><div style="height:1500px"></div><shop-chat id="floating"></shop-chat>
<script>
customElements.define('shop-search', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:block;width:300px;height:40px;background:#eee}</style><input>'; } });
customElements.define('shop-chat', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{position:fixed;inset:0;pointer-events:none}button{position:absolute;right:20px;bottom:20px;width:60px;height:60px}</style><button>Chat</button>'; } });
</script>`);
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'stills-')), info = {};
await shadowStills(p, out, 'desktop', info);
const marked = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-still]')].map((e) => e.id));
assert.deepEqual(marked, ['inpage'], `only the widget in the page is photographed (${marked})`);
assert.deepEqual(Object.values(info.shadowStills || {}).map((s) => s.tag), ['shop-search']);
await browser.close(); fs.rmSync(out, { recursive: true, force: true });
console.log('capture-floating-widget: ok');
