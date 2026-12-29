// A picked part that fills the window (a full-bleed hero) is framed just inside the window's edges, so it plainly
// shows as picked; its bottom, which runs on below the fold, gets no line (Jeremy, 2026-12-29). A part well inside the
// window keeps its frame just outside it. Scrolled so the hero's top is gone, the top line goes too.
// Usage: node test-area-edge-frame.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';

const W = readFileSync(new URL('../platform/worker/src/index.js', import.meta.url), 'utf8');
const AREA = `<script>(${W.slice(W.indexOf('function areaBridge()'), W.indexOf('const AREA_BRIDGE')).trim()})()</script>`;
const inner = `<!doctype html><body style="margin:0;font:16px sans-serif">
<div id="block-h" class="sqs-block"><img id="hero" alt="hero" style="display:block;width:100%;height:130vh;background:#789"></div>
<div id="block-a" class="sqs-block" style="padding:40px"><h2 id="h" style="margin:0;width:300px">A heading</h2></div><div style="height:900px"></div>${AREA}`;
const outer = `<!doctype html><body style="margin:0"><iframe id="f" src="/inner" style="border:0;width:1000px;height:600px"></iframe>`;
const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(q.url === '/inner' ? inner : outer); }).listen(0);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForTimeout(300);
const f = page.frames()[1];
await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ type: 'preserve-area-mode', on: true, sels: ['#hero', '#h'] }, '*')); await page.waitForTimeout(300);
const marks = () => f.evaluate(() => [...document.querySelectorAll('#preserve-area-layer .pa-pick')].filter((m) => m.style.display !== 'none').map((m) => {
  const s = getComputedStyle(m), r = m.getBoundingClientRect();
  return { edge: m.classList.contains('pa-edge'), sides: ['Top', 'Right', 'Bottom', 'Left'].filter((k) => parseFloat(s['border' + k + 'Width']) > 0), l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), outline: s.outlineStyle };
}));
await f.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
let m = await marks();
assert.equal(m.length, 1, 'only the hero shows at the top of the page');
assert.equal(m[0].edge, true, 'the full-bleed hero is framed inside the window');
assert.deepEqual(m[0].sides, ['Top', 'Right', 'Left'], 'on its top, right and left; its bottom runs on below the fold');
assert.ok(m[0].l >= 0 && m[0].t >= 0 && m[0].r <= 1000 && m[0].b <= 600, 'and the whole frame is on screen');
await f.evaluate(() => scrollTo(0, innerHeight * 1.3 - 200)); await page.waitForTimeout(200);
m = await marks();
const hero = m.find((x) => x.edge), head = m.find((x) => !x.edge);
assert.deepEqual(hero.sides, ['Right', 'Bottom', 'Left'], 'scrolled down, the hero\'s top has gone off screen and its bottom shows');
assert.ok(head && head.outline === 'solid' && head.sides.length === 0, 'a heading inside the window keeps its frame just outside it');
await browser.close(); server.close();
console.log('area-edge-frame: ok');
