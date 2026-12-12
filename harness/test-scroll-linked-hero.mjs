// A hero section built as a <header> taller than the window, holding a tilted wall that straightens as the page
// scrolls, eased so that it creeps the last little way for seconds (aPear's wall of project shots, a Webflow interaction
// with smoothing; held-back run 2, 2026-12-11). Three things kept it from being recorded, so it was saved part-way and
// lay over the headline: anything inside a <header> was taken for the site's menu bar; the long ease read as "moves by
// itself"; and its 3D transform was read as 17 numbers ("matrix3d" has a 3 in it), so the copy could only jump between
// recorded looks. A piece in a real menu bar is still left out. Usage: node test-scroll-linked-hero.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><html><style>body{margin:0}section{height:1500px}</style>
<header style="position:sticky;top:0;height:60px;background:#eee"><div id="nav" style="width:100px;height:40px;background:#c33"></div></header>
<header style="height:1600px;overflow:hidden"><div id="panel" style="position:fixed;left:0;top:60px;height:300px;width:50%;background:#fc8"></div><div id="wall" style="width:600px;height:600px;background:#8cf"></div></header>
<section></section>
<script>var cur=0;function want(){return Math.min(1,scrollY/800)}
(function f(){cur+=(want()-cur)*0.035;var k=cur;
document.getElementById('wall').style.transform='translate3d('+(400*(1-k)).toFixed(3)+'px,0,0) scale3d('+(0.8+0.2*k).toFixed(5)+','+(0.8+0.2*k).toFixed(5)+',1) rotateX('+(15*(1-k)).toFixed(3)+'deg)';
document.getElementById('panel').style.width=(50*(1-k)).toFixed(3)+'%';
document.getElementById('nav').style.transform='translateX('+(50*k).toFixed(2)+'px)';requestAnimationFrame(f)})()</script></html>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html); await page.waitForTimeout(500);
await scrollLinked(page);
const got = await page.evaluate(() => ['wall', 'nav', 'panel'].map((id) => document.getElementById(id).getAttribute('data-pv-scroll')));
assert.ok(got[0], 'the wall inside a hero <header> is recorded');
const pts = JSON.parse(got[0]);
const x = (m) => +m.slice(m.indexOf('(') + 1).split(',')[12];
assert.ok(/^matrix3d/.test(pts[0][1]) && Math.abs(x(pts[0][1]) - 400) < 12 && pts.some((p) => p[1] === 'none' || Math.abs(x(p[1])) < 12), `from tilted at the side to straight in place (${got[0].slice(0, 200)})`);
assert.equal(got[1], null, 'a piece in the site\'s own menu bar is still left out');
// The wall eases into place after the scroll stops (a time constant near half a second here): its pace is noted, and
// the copy's wall trails the scroll the same way rather than snapping.
const pace = +(await page.evaluate(() => document.getElementById('wall').getAttribute('data-pv-scroll-s')));
assert.ok(pace > 250 && pace < 900, `the wall's easing pace is recorded (${pace} ms)`);
// A pinned panel whose width the site's code closes to nothing as the page scrolls (it is 0 wide at the foot of the page).
const pw = JSON.parse(got[2] || '[]');
assert.ok(pw.length && Math.abs(pw[0][4] - 50) < 1.5 && pw.some((p) => p[4] < 1), `the panel's width is recorded from half the window to nothing (${got[2]})`);
// The copy: saved at the top, the site's script gone, ours in its place (a new page, so the site's own loop is gone
// too). Half-way between two recorded looks the wall is half-way, not at one or the other.
const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
const copy = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await copy.setContent('<!doctype html>' + saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>'));
const at = async (y) => { await copy.evaluate((y) => scrollTo(0, y), y); await copy.waitForTimeout(250); return copy.evaluate(() => new DOMMatrix(getComputedStyle(document.getElementById('wall')).transform).m41); };
const a = pts[0], b = pts[1], base = await copy.evaluate(() => document.getElementById('wall').parentElement.getBoundingClientRect().top + scrollY);
await copy.evaluate(() => scrollTo(0, 0)); await copy.waitForTimeout(2500);
const x0 = await copy.evaluate(() => new DOMMatrix(getComputedStyle(document.getElementById('wall')).transform).m41);
await copy.evaluate((y) => scrollTo(0, y), base + b[0]); await copy.waitForTimeout(120);
const xEarly = await copy.evaluate(() => new DOMMatrix(getComputedStyle(document.getElementById('wall')).transform).m41);
await copy.waitForTimeout(3000);
const xLate = await copy.evaluate(() => new DOMMatrix(getComputedStyle(document.getElementById('wall')).transform).m41);
assert.ok(Math.abs(xEarly - x0) < Math.abs(xLate - x0) * 0.6 && Math.abs(xLate - x(b[1])) < 6, `the copy's wall trails the scroll, then arrives (${x0} -> ${xEarly} -> ${xLate})`);
const at2 = async (y) => { await copy.evaluate((y) => scrollTo(0, y), y); await copy.waitForTimeout(3000); return copy.evaluate(() => new DOMMatrix(getComputedStyle(document.getElementById('wall')).transform).m41); };
const mid = await at2(base + (a[0] + b[0]) / 2), want = (x(a[1]) + x(b[1])) / 2;
const panel = await copy.evaluate(() => document.getElementById('panel').getBoundingClientRect().width);
await browser.close();
assert.ok(panel > 400 && panel < 620, `and in the copy the panel is part-way closed there (${panel})`);
assert.ok(Math.abs(mid - want) < 6 && Math.abs(x(a[1]) - x(b[1])) > 30, `between two recorded looks the copy is in between (${mid} for ${x(a[1])}..${x(b[1])})`);
console.log('scroll-linked-hero: ok');
