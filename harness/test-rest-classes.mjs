// Floating parts are saved as a visitor finds them on arrival (capture.mjs noteRest / putRest, gap row 120): Sander
// Martens' floating menu is hidden by the site's code on some scrolls, and was left hidden back at the top; the copy,
// saved after our recordings had scrolled the page, kept it hidden, and our "shows only further down" check took it for
// a back-to-top button. A real back-to-top button keeps that mark. Usage: node test-rest-classes.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { noteRest, putRest, putPlayButtons, scrollShown } from './capture.mjs';

const page = `<!doctype html><html><head><style>body{margin:0;height:4000px;font:16px sans-serif}
nav{position:fixed;top:18px;left:40%;padding:8px 14px;background:#222;color:#fff;transition:opacity .2s}nav.gone{opacity:0;visibility:hidden}
#top{position:fixed;right:20px;bottom:20px;width:40px;height:40px;background:#c00;display:none}#top.on{display:block}</style></head><body>
<nav class="pill">Work · Blog</nav><a id="top" href="#"></a>
<script>var n=document.querySelector('nav'),t=document.getElementById('top');
var last=0;addEventListener('scroll',function(){t.classList.toggle('on',scrollY>300);n.classList.toggle('gone',scrollY<last);last=scrollY});
t.addEventListener('click',function(e){e.preventDefault();scrollTo(0,0)});</script></body></html>`;
const b = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.setContent(page);
  await p.evaluate(noteRest);
  // Our recordings scroll the page through before the scroll-down check runs.
  for (const y of [800, 2000, 0]) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(150); }
  await scrollShown(p);
  const before = await p.evaluate(() => [document.querySelector('nav').className, document.querySelector('nav').hasAttribute('data-pv-scrollshow')]);
  assert.ok(/gone/.test(before[0]), 'the site’s code left the menu hidden after scrolling (as on the live site)');
  assert.ok(before[1], 'and the scroll-down check took it for a part that shows further down');
  const n = await p.evaluate(putRest);
  const st = await p.evaluate(() => ({ cls: document.querySelector('nav').className, navMark: document.querySelector('nav').hasAttribute('data-pv-scrollshow'), topMark: document.getElementById('top').hasAttribute('data-pv-scrollshow'), vis: getComputedStyle(document.querySelector('nav')).visibility }));
  assert.ok(n >= 1, `parts put back (${n})`);
  assert.equal(st.cls, 'pill', 'the menu has its classes on arrival');
  assert.equal(st.vis, 'visible', 'and shows');
  assert.ok(!st.navMark, 'the menu is not taken for a part that only shows further down');
  assert.ok(st.topMark, 'the back-to-top button still is');
  // A slideshow's own pause button our recording pressed: it reads as on arrival, and its recorded press is turned round
  // with it (Finishedge, 2026-12-30). One whose press was not recorded is put back too; one that still reads the same is left.
  await p.setContent(`<!doctype html><html><body><button class="slideshow__autoplay" aria-label="Pause slideshow" data-pv-at="7"></button><div aria-live="off" data-pv-at="8"></div>
<button class="slideshow__autoplay b" aria-label="Pause slideshow"></button><button class="slideshow__autoplay c" aria-label="Play slideshow"></button>
<script type="application/x-preserve-acts" id="preserve-acts-data">[{"k":"c","t":["7"],"ch":{"7":{"c":[[],["is--paused"]],"a":{"aria-label":["Play slideshow","Pause slideshow"]}},"8":{"a":{"aria-live":["polite","off"]}}},"add":[],"u":{"again":true}}]</script></body></html>`);
  await p.evaluate(noteRest);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button:not(.c)')) { b.classList.add('is--paused'); b.setAttribute('aria-label', 'Play slideshow'); } document.querySelector('[aria-live]').setAttribute('aria-live', 'polite'); });
  assert.equal(await p.evaluate(putPlayButtons), 2);
  assert.deepEqual(await p.evaluate(() => [[...document.querySelectorAll('button')].map((b) => b.className + ':' + b.getAttribute('aria-label')), document.querySelector('[aria-live]').getAttribute('aria-live'), JSON.parse(document.getElementById('preserve-acts-data').textContent)[0].ch]), [
    ['slideshow__autoplay:Pause slideshow', 'slideshow__autoplay b:Pause slideshow', 'slideshow__autoplay c:Play slideshow'], 'off',
    { 7: { c: [['is--paused'], []], a: { 'aria-label': ['Pause slideshow', 'Play slideshow'] } }, 8: { a: { 'aria-live': ['off', 'polite'] } } }], 'the press now pauses');
  console.log('floating parts as on arrival: ok');
} finally { await b.close(); }
