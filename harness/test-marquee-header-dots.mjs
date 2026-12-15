// An older Squarespace template (7.0's Marquee family; Modern Human HR, Jeremy's feedback 2026-12-14) lost three things:
// 1. Its <header> carries the announcement bar's drop-zone class, and the overlay list dropped the whole header (menu
//    and logo), in the copy and in the check's live picture alike. The bar inside it must still go.
// 2. Its section dots at the side switch as the page scrolls, but <body> is named "parallax-scrolling", which the
//    scroll-spy recorder took for a scrolling band around everything, so nothing was recorded and the dots stayed blank.
// 3. Each section's picture sits in a frame the window holds and slides in; the site moves the picture only while its
//    section is in view. Coming back up it differed out of sight and was taken for a one-time reveal (not recorded),
//    and the first picture was measured from where its frame sat part-way down the page (saved out of sight).
// Usage: node test-marquee-header-dots.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch, OVERLAY_SELECTORS, OVERLAY_HIDE_CSS } from './lib.mjs';
import { scrollLinked, scrollSpy } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

// 1. The header that is also the drop zone stays; a plain drop zone and the bar go.
{
  const html = `<header id="header" class="sqs-announcement-bar-dropzone"><div class="sqs-announcement-bar">Sale!</div><h1 class="site-title">Site</h1><nav><a href="/a">a</a></nav></header>
<div class="sqs-announcement-bar-dropzone" id="plain"><div class="sqs-announcement-bar">Sale!</div></div><main>Body</main>`;
  const $ = cheerio.load(html);
  $(OVERLAY_SELECTORS.join(',')).remove();
  assert.equal($('header nav a').length, 1, 'the header holding the menu is kept when the copy is built');
  assert.equal($('.sqs-announcement-bar').length, 0, 'the bar inside it is still dropped');
  assert.equal($('#plain').length, 0, 'a plain drop zone is still dropped');
  const browser = await launch();
  const page = await browser.newPage();
  await page.setContent(`<!doctype html>${html}<style>${OVERLAY_HIDE_CSS}</style>`);
  const shown = await page.evaluate(() => [document.querySelector('header nav').getBoundingClientRect().height > 0, document.querySelector('header .sqs-announcement-bar').getBoundingClientRect().height]);
  await browser.close();
  assert.ok(shown[0], 'on the live page the checks hide overlays on, the header still shows');
  assert.equal(shown[1], 0, 'and its bar is hidden');
}

// 2 and 3: a Marquee-like page.
const page3 = `<!doctype html><html><body class="parallax-scrolling has-nav"><style>body{margin:0}.sec{height:1800px;position:relative}.sec.first{height:100vh}
#frames .f{position:fixed;left:0;top:0;width:100%;height:100vh;overflow:hidden}#frames img{position:absolute;left:0;top:0;width:100%;height:100%;background:#c96}
#dots{position:fixed;right:10px;top:40%}#dots a{display:block;width:10px;height:10px;margin:8px;border-radius:50%}#dots a.active{background:#000}</style>
<nav id="dots"><a href="#s0" class="active"></a><a href="#s1"></a><a href="#s2"></a></nav>
<div id="frames"><div class="f" id="f0"><img id="p0"></div><div class="f" id="f1"><img id="p1"></div><div class="f" id="f2"><img id="p2"></div></div>
<div class="sec first" data-k="0"></div><div class="txt" style="height:900px"></div><div class="sec" data-k="1"></div><div class="sec" data-k="2"></div>
<script>var S=[].slice.call(document.querySelectorAll('.sec')),F=[0,1,2].map(function(i){return document.getElementById('f'+i)}),P=[0,1,2].map(function(i){return document.getElementById('p'+i)}),D=[].slice.call(document.querySelectorAll('#dots a'));
function f(){var y=scrollY,vh=innerHeight;S.forEach(function(s,i){var top=s.offsetTop,off=top-y;
var t=i===0?Math.max(-y,-vh-900):(off>vh?-vh:off);F[i].style.transform='translate3d(0,'+t+'px,0)';
if(off<vh&&off+s.offsetHeight>0)P[i].style.transform='translateY('+(-off*0.4).toFixed(1)+'px)'});
var k=0;S.forEach(function(s,i){if(y>=s.offsetTop-vh/2)k=i});D.forEach(function(a,i){a.classList.toggle('active',i===k)})}
addEventListener('scroll',f);f()</script></body></html>`;
{
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(page3);
  const spy = await scrollSpy(page);
  const dots = await page.evaluate(() => [...document.querySelectorAll('#dots a')].map((a) => a.getAttribute('data-pv-spy')));
  assert.ok(spy.kept >= 2 && dots.filter(Boolean).length >= 2, `the dots on a page whose <body> is named "parallax-scrolling" are recorded (${JSON.stringify(spy)})`);
  await page.setContent(page3);
  // Down to the foot and back first, as the capture's earlier steps do: the later pictures are then left far down.
  for (let y = 0; y < 5000; y += 400) { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(30); }
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
  // The live look partway through the second section, where its frame and picture are both moving.
  const at = (y) => page.evaluate(async (y) => { scrollTo(0, y); await new Promise((r) => setTimeout(r, 150)); return ['f1', 'p1'].map((id) => new DOMMatrix(getComputedStyle(document.getElementById(id)).transform).m42); }, y);
  // Measured in a shorter window too: the first section is a window high, so everything after it starts higher up.
  const live = [await at(1900), await at(2300)];
  await page.setViewportSize({ width: 1200, height: 600 }); await page.waitForTimeout(100);
  const liveShort = [await at(1700), await at(2100)];
  await page.setViewportSize({ width: 1200, height: 800 }); await page.waitForTimeout(100);
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
  await scrollLinked(page);
  const rec = await page.evaluate(() => ['p0', 'p1', 'p2'].map((id) => document.getElementById(id).getAttribute('data-pv-scroll')));
  // The copy: saved at the top, the site's script gone, ours in its place, the same two places.
  const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  await page.setContent('<!doctype html>' + saved.replace('</body>', SCROLL_FX_SCRIPT + '</body>'));
  const copy = [await at(1900), await at(2300)];
  await page.setViewportSize({ width: 1200, height: 600 }); await page.waitForTimeout(100);
  const copyShort = [await at(1700), await at(2100)];
  await browser.close();
  copy.forEach((c, k) => c.forEach((v, i) => assert.ok(Math.abs(v - live[k][i]) < 30, `in the copy the second frame and its picture sit where they did live (${JSON.stringify({ live, copy })})`)));
  // The frame itself (the picture moves inside it by the site's own sums, which scale with the window).
  copyShort.forEach((c, k) => assert.ok(Math.abs(c[0] - liveShort[k][0]) < 30, `and in a shorter window the second frame keeps step with its section (${JSON.stringify({ liveShort, copyShort })})`));
  assert.ok(rec[1] && rec[2], `a picture moved only while its section is in view is recorded (${rec.map((r) => !!r)})`);
  const p0 = JSON.parse(rec[0]);
  assert.equal(p0[0][0], 0, `the first picture is measured from its frame at the top of the page (${rec[0].slice(0, 80)})`);
}
console.log('marquee-header-dots: ok');
