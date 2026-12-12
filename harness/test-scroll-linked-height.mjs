// A line that grows down the page as it scrolls, by a height the site's code writes on it (BetterPet Pro's progress line
// beside its "how it works" cards, 2026-12-12: saved at nothing, so the copy never drew it). The written height is
// recorded like a written width and the copy sets it as the page scrolls. Usage: node test-scroll-linked-height.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><html><style>body{margin:0}section{height:1200px}#track{position:relative;height:1700px}</style>
<section></section><div id="track"><div id="line" style="position:absolute;left:40px;top:0;width:20px;height:0%;background:#c93"></div></div><section></section>
<script>addEventListener('scroll',function(){var t=document.getElementById('track').getBoundingClientRect();var k=Math.max(0,Math.min(1,(innerHeight/2-t.top)/t.height));document.getElementById('line').style.height=(100*k).toFixed(3)+'%'})</script></html>`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html); await page.waitForTimeout(300);
await scrollLinked(page);
const got = await page.evaluate(() => { const e = document.getElementById('line'); return [e.getAttribute('data-pv-scroll'), e.getAttribute('data-pv-scroll-w')]; });
assert.ok(got[0] && got[1] === 'h%', `the line's written height is recorded (${got})`);
const pts = JSON.parse(got[0]);
assert.ok(pts[0][4] < 2 && pts[pts.length - 1][4] > 98, `from nothing to its full height (${got[0].slice(0, 200)})`);
const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
const copy = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await copy.setContent('<!doctype html>' + saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>'));
const h = async (y) => { await copy.evaluate((y) => scrollTo(0, y), y); await copy.waitForTimeout(200); return copy.evaluate(() => document.getElementById('line').getBoundingClientRect().height); };
const top = await h(0), mid = await h(1650), end = await h(3300);
await browser.close();
assert.ok(top < 20 && mid > 600 && mid < 1100 && end > 1650, `in the copy it grows with the scroll (${top}, ${mid}, ${end})`);
console.log('scroll-linked-height: ok');
