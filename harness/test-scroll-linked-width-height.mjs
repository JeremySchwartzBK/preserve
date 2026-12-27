// A picture that grows from a card to the whole window as the page scrolls, by a width and a height the site's code
// writes on it together (a studio's opening picture, spot check 4 rerun, 2026-12-23). The record carried one written
// size, the width, so in the copy the picture grew sideways only and what was pinned to its box ended some 230 px
// short. The height now goes beside the width as a record of its own, and the copy sets both as the page scrolls.
// A piece with only a width or only a height written is recorded as before (test-scroll-linked-height.mjs).
// Usage: node test-scroll-linked-width-height.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><html><style>body{margin:0}section{height:1000px}#room{position:relative;height:2000px}</style>
<section></section><div id="room"><div id="pic" style="position:sticky;top:0;width:300px;height:200px;background:#369"></div><div id="only" style="position:absolute;right:0;top:0;width:100px;height:50px;background:#963"></div></div><section></section>
<script>function go(){var t=document.getElementById('room').getBoundingClientRect();var k=Math.max(0,Math.min(1,-t.top/800));var p=document.getElementById('pic');p.style.width=(300+900*k).toFixed(2)+'px';p.style.height=(200+500*k).toFixed(2)+'px';document.getElementById('only').style.width=(100+200*k).toFixed(2)+'px'}addEventListener('scroll',go);go()</script></html>`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html); await page.waitForTimeout(300);
await scrollLinked(page);
const got = await page.evaluate(() => { const a = (id, n) => document.getElementById(id).getAttribute(n); return { w: a('pic', 'data-pv-scroll-w'), h: a('pic', 'data-pv-scroll-h'), hu: a('pic', 'data-pv-scroll-hu'), ow: a('only', 'data-pv-scroll-w'), oh: a('only', 'data-pv-scroll-h') }; });
assert.equal(got.w, 'px', 'the width is recorded as before: ' + JSON.stringify(got));
assert.ok(got.h && got.hu === 'px', 'and the height beside it: ' + JSON.stringify(got));
const hp = JSON.parse(got.h); assert.ok(Math.abs(hp[0][1] - 200) < 3 && Math.abs(hp[hp.length - 1][1] - 700) < 3, 'from the card\'s height to the full one: ' + got.h);
assert.deepEqual([got.ow, got.oh], ['px', null], 'a piece with only its width written gets no height record');
const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
const copy = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await copy.setContent('<!doctype html>' + saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>'));
const at = async (y) => { await copy.evaluate((y) => scrollTo(0, y), y); await copy.waitForTimeout(200); return copy.evaluate(() => { const r = document.getElementById('pic').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }); };
const a = await at(0), b = await at(1400), c = await at(2200);
assert.ok(Math.abs(a[0] - 300) < 4 && Math.abs(a[1] - 200) < 4, 'in the copy the picture starts as the card: ' + a);
assert.ok(Math.abs(b[0] - 750) < 40 && Math.abs(b[1] - 450) < 25, 'half-way it is half grown, in width and in height: ' + b);
assert.ok(Math.abs(c[0] - 1200) < 4 && Math.abs(c[1] - 700) < 4, 'and at the end it has its full width and height: ' + c);
// A copy saved before this, with no height record: the width alone, as before.
const old = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await old.setContent('<!doctype html>' + saved.replace(/ data-pv-scroll-h="[^"]*"/, '').replace('</body>', () => SCROLL_FX_SCRIPT + '</body>'));
await old.evaluate(() => scrollTo(0, 2200)); await old.waitForTimeout(200);
const o = await old.evaluate(() => { const r = document.getElementById('pic').getBoundingClientRect(); return [Math.round(r.width), document.getElementById('pic').style.getPropertyPriority('height')]; });
assert.deepEqual(o, [1200, ''], 'without the record the height is left alone: ' + o);
await browser.close();
console.log('scroll-linked-width-height: ok');
process.exit(0);
