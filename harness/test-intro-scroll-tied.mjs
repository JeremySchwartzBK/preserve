// Cards that fly to their places as the page opens and then drift apart as it is scrolled (The Creator Accountant's
// hero, a never-seen Webflow site, 2026-12-22): the scroll record took each card, and a part the scroll player moves
// was never given its opening, so the copy opened with the cards simply there. A part that itself follows the scroll
// now keeps its own opening where that ends on the look the scroll record holds at the top; the copy plays it over
// the scroll player's hold and hands the part back. A part inside something that follows the scroll stays its.
// Usage: node test-intro-scroll-tied.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { INTRO_INIT, markIntros } from './capture.mjs';
import { REVEAL_SCRIPT, SCROLL_FX_SCRIPT } from './build.mjs';

// As on the site, each card is held away and unseen by its own styles until the script brings it in.
const live = `<!doctype html><style>body{margin:0;height:3000px}.card{position:absolute;top:100px;width:120px;height:80px;background:#246;opacity:0;transform:translate(-300px,0px)}#c{left:400px}#box{position:absolute;left:100px;top:300px}#in{position:static}</style>
<div id="c" class="card"></div><div id="box"><div id="in" class="card"></div></div>
<script>setTimeout(function(){var t0=performance.now();(function f(){var k=Math.min(1,(performance.now()-t0)/600);['c','in'].forEach(function(i){var e=document.getElementById(i);e.style.opacity=k;e.style.transform='translate('+(-300*(1-k))+'px,0px)'});if(k<1)requestAnimationFrame(f)})()},200);</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(INTRO_INIT);
// What the scroll record leaves on the page before the openings are marked: the card and the box each follow the scroll.
// The card stands a hair off where its opening ended (a site that eases its scroll effects, read after the page was
// scrolled through and back).
const tie = (page) => page.evaluate(() => { for (const i of ['c', 'box']) document.getElementById(i).setAttribute('data-pv-scroll', JSON.stringify([[0, 'matrix(1, 0, 0, 1, 0.4, 0)', 1], [500, 'matrix(1, 0, 0, 1, 300, 0)', 1]])); document.getElementById('c').style.transform = 'translate(0.4px, 0px)'; });
// As in a capture, the page is scrolled through within moments of its load, and the card moves with it.
const marked = async () => { const page = await ctx.newPage(); await page.goto(base + '/', { waitUntil: 'load' }); await sleep(1200);
  await page.evaluate(async () => { const e = document.getElementById('c'); for (const y of [300, 600, 0]) { scrollTo(0, y); e.style.transform = 'translate(' + (y * 0.6) + 'px, 0px)'; await new Promise((r) => setTimeout(r, 150)); } });
  await tie(page); await markIntros(page); return page; };

process.env.PRESERVE_OFF = 'introScrollTied';
let page = await marked();
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-reveal]').length), 0, 'with the switch off, a part that follows the scroll gets no opening, as before');
await page.close();
delete process.env.PRESERVE_OFF;
page = await marked();
const got = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id));
assert.deepEqual(got, ['c'], 'the card that follows the scroll keeps its opening; the one inside a scroll-tied box does not: ' + got);
const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
copy = '<!doctype html>' + html.replace('</body>', SCROLL_FX_SCRIPT + REVEAL_SCRIPT + '</body>');
const c = await browser.newPage({ viewport: { width: 1000, height: 700 } });
await c.goto(base + '/copy', { waitUntil: 'load' });
const at = () => c.evaluate(() => { const e = document.getElementById('c'), s = getComputedStyle(e); return { x: Math.round(new DOMMatrix(s.transform).e), o: +(+s.opacity).toFixed(2) }; });
const a0 = await at();
assert.ok(a0.x < -150 && a0.o < 0.5, 'the copy opens with the card away from its place and faint: ' + JSON.stringify(a0));
await sleep(450);
const a1 = await at();
assert.ok(a1.x > a0.x, 'and it is on its way in: ' + JSON.stringify([a0, a1]));
// A visitor who scrolls while it plays: at its end the card is where the scroll puts it.
await c.evaluate(() => scrollTo(0, 250));
await sleep(1500);
const a2 = await at();
assert.ok(Math.abs(a2.x - 150) <= 2 && a2.o === 1, 'at the end the scroll player has it again, at the place for this scroll: ' + JSON.stringify(a2));
await c.evaluate(() => scrollTo(0, 0)); await sleep(300);
const a3 = await at();
assert.ok(Math.abs(a3.x) <= 1, 'and back at the top it rests where the opening left it: ' + JSON.stringify(a3));
await browser.close(); srv.close();
console.log('intro on a scroll-tied part: ok');
