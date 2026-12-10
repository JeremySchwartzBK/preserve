// A picture that got its width and height from our capture (data-pv-dims) and has not loaded keeps its shape wherever
// the site's rules set its width alone (build.mjs DIMS_CSS). Linker's press cards (Webflow round 1, 2026-12-10): a lazy
// picture far along a carousel never loads, kept our 1,560 px height in a 500 px wide card, and made the whole row as tall.
// Usage: node test-build-dims.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { DIMS_CSS } from './build.mjs';

const img = (cls) => `<img class="${cls}" loading="lazy" src="http://127.0.0.1:9/never.png" width="2340" height="1560" data-pv-dims="">`;
const page = `<!doctype html><html><head>${DIMS_CSS}<style>body{margin:0}.card{width:300px}.wide{width:100%}.set{width:100%;height:80px}.strip{height:120px;width:auto}</style></head>
<body><div class="card">${img('wide')}${img('set')}${img('strip')}</div><div style="width:5000px">${img('free')}</div></body></html>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await p.setContent(page); await p.waitForTimeout(300);
const size = (c) => p.evaluate((c) => { const e = document.querySelector('.' + c); return [e.offsetWidth, e.offsetHeight]; }, c);
assert.deepEqual(await size('wide'), [300, 200], 'a width from the site alone: the picture keeps its shape at that width');
assert.deepEqual(await size('set'), [300, 80], 'a height the site sets still wins');
assert.deepEqual(await size('strip'), [180, 120], 'a strip picture sized by its height gets its width from its shape');
assert.deepEqual(await size('free'), [2340, 1560], 'with no rule from the site it has the size we wrote');
await browser.close();
console.log('build-dims: ok');
