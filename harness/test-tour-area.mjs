// Selecting what a Tour stop is about, in the review frame (platform/worker/src/index.js areaBridge; Jeremy,
// 2026-12-18): a click picks one part, shift-click adds or takes one away, dragging a box picks the parts mostly inside
// it. Each change goes to the app as selectors that find the same parts again, plus the first part's block and point.
// Usage: node test-tour-area.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';

const W = readFileSync(new URL('../platform/worker/src/index.js', import.meta.url), 'utf8');
const AREA = `<script>(${W.slice(W.indexOf('function areaBridge()'), W.indexOf('const AREA_BRIDGE')).trim()})()</script>`;
const inner = `<!doctype html><body style="margin:0;font:16px sans-serif">
<div id="block-a" class="sqs-block" style="position:absolute;left:40px;top:40px;width:400px"><div><h2 style="margin:0">A heading</h2><p>First paragraph of words.</p><p>Second paragraph of words.</p></div></div>
<div id="block-b" class="sqs-block" style="position:absolute;left:600px;top:40px;width:300px"><img alt="pic" style="width:300px;height:200px;display:block;background:#ccc"></div>
<div id="block-c" class="sqs-block" style="position:absolute;left:460px;top:200px;width:120px;height:80px"><a href="#" class="link"></a><img id="pc" alt="covered" style="position:absolute;left:0;top:0;width:120px;height:80px;pointer-events:none;background:#999"><div style="position:absolute;left:0;top:0;width:120px;height:80px;opacity:0"></div></div>
<main id="wrap" style="position:absolute;left:0;top:300px;width:1000px;height:900px"><div id="stats" style="position:absolute;left:40px;top:40px;width:500px;display:flex;gap:60px"><div><div class="n">120+</div><div class="l">Clients</div></div><div><div class="n">9</div><div class="l">Years</div></div></div></main><div id="win" style="position:absolute;left:600px;top:420px;z-index:2;width:340px;height:120px;overflow:hidden"><div id="track" style="display:flex;width:1400px;transform:translateX(-20px)"><div class="card" style="width:320px;height:110px;margin-right:20px"><h3 style="margin:0">Card one</h3></div><div class="card" style="width:320px;height:110px;margin-right:20px"><h3 style="margin:0">Card two</h3></div><div class="card" style="width:320px;height:110px"><h3>Card three</h3></div></div></div>${AREA}`;
const outer = `<!doctype html><body style="margin:0"><iframe id="f" src="/inner" style="border:0;width:1000px;height:600px"></iframe>
<script>window.got=[];addEventListener('message',function(e){if(e.data&&e.data.type==='preserve-area')got.push(e.data)})</script>`;
const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(q.url === '/inner' ? inner : outer); }).listen(0);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForTimeout(300);
await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ type: 'preserve-area-mode', on: true, sels: [] }, '*')); await page.waitForTimeout(200);
const last = () => page.evaluate(() => window.got[window.got.length - 1]);
const count = () => page.evaluate(() => window.got.length);
const resolve = (sels) => page.frames()[1].evaluate((s) => s.map((q) => document.querySelector(q)?.textContent?.trim() || document.querySelector(q)?.tagName), sels);
await page.mouse.click(80, 50); await page.waitForTimeout(150);
let m = await last();
assert.deepEqual(await resolve(m.sels), ['A heading'], 'a click picks the part under it');
assert.equal(m.done, true, 'letting go without Shift goes straight on to the note');
assert.equal(m.blockId, 'block-a', 'with its block, as a pin has always been stored');
assert.ok(m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1, 'and a point inside that block');
await page.keyboard.down('Shift'); await page.mouse.click(80, 85); await page.keyboard.up('Shift'); await page.waitForTimeout(150);
assert.deepEqual(await resolve((await last()).sels), ['A heading', 'First paragraph of words.'], 'shift-click adds a part');
assert.equal((await last()).done, false, 'and waits for Done');
await page.keyboard.down('Shift'); await page.mouse.click(80, 50); await page.keyboard.up('Shift'); await page.waitForTimeout(150);
assert.deepEqual(await resolve((await last()).sels), ['First paragraph of words.'], 'and takes one away');
await page.mouse.move(580, 20); await page.mouse.down(); await page.mouse.move(700, 120, { steps: 4 }); await page.mouse.move(930, 260, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
assert.deepEqual(await resolve((await last()).sels), ['IMG'], 'a dragged box picks what is mostly inside it');
// A picture under the site's own see-through layer, the picture itself set to ignore the pointer
// (Squarespace image blocks; Jeremy, 2026-12-23: heroes and footer badges couldn't be clicked).
await page.mouse.click(520, 240); await page.waitForTimeout(150);
assert.deepEqual(await page.frames()[1].evaluate((s) => s.map((q) => document.querySelector(q)?.id), (await last()).sels), ['pc'], 'a click on a picture under a see-through layer picks the picture');
// A row of numbers in plain boxes, inside a wrapper as big as the page (Lantern, 2026-12-18).
await page.mouse.click(60, 352); await page.waitForTimeout(150);
assert.deepEqual(await resolve((await last()).sels), ['120+'], 'a click on a number picks the number, not the page wrapper');
m = await last();
assert.ok(m.blockId.startsWith('el:') && m.x === 0 && m.y === 0, 'with no block of its own, the pin is kept on the part itself, not the page body (Lantern pins drew a screen down from their stop)');
assert.deepEqual(await resolve([m.blockId.slice(3)]), ['120+'], 'and that pin finds the part again');
let before = await count(); await page.mouse.click(900, 560); await page.waitForTimeout(150);
assert.equal(await count(), before, 'a click on empty background picks nothing');
await page.mouse.move(25, 325); await page.mouse.down(); await page.mouse.move(300, 380, { steps: 4 }); await page.mouse.move(400, 400, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
assert.deepEqual((await resolve((await last()).sels)).sort(), ['120+', '9', 'Clients', 'Years'], 'a drag across the numbers picks each of them');
assert.ok(!(await last()).sels.some((q) => /#wrap|\[id="wrap"\]$/.test(q)), 'never the wrapper');
// A card in a sliding carousel: the stop takes the carousel's window, which stays put as the cards slide (Jeremy, 2026-12-18).
await page.mouse.click(640, 440); await page.waitForTimeout(150);
m = await last();
assert.deepEqual(await page.frames()[1].evaluate((s) => s.map((q) => document.querySelector(q)?.id), m.sels), ['win'], 'a click on a carousel card picks the carousel window');
await page.mouse.move(590, 410); await page.mouse.down(); await page.mouse.move(800, 500, { steps: 4 }); await page.mouse.move(950, 545, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
assert.deepEqual(await page.frames()[1].evaluate((s) => s.map((q) => document.querySelector(q)?.id), (await last()).sels), ['win'], 'and so does a drag across it');
await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ type: 'preserve-area-mode', on: false }, '*')); await page.waitForTimeout(150);
assert.equal(await page.frames()[1].evaluate(() => getComputedStyle(document.getElementById('preserve-area-layer')).display), 'none', 'turned off, the page is left alone');
await browser.close(); server.close();
console.log('tour-area: ok');
