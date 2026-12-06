// Floating parts are saved as a visitor finds them on arrival (capture.mjs noteRest / putRest, gap row 120): Sander
// Martens' floating menu is hidden by the site's code on some scrolls, and was left hidden back at the top; the copy,
// saved after our recordings had scrolled the page, kept it hidden, and our "shows only further down" check took it for
// a back-to-top button. A real back-to-top button keeps that mark. Usage: node test-rest-classes.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { noteRest, putRest, scrollShown } from './capture.mjs';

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
  console.log('floating parts as on arrival: ok');
} finally { await b.close(); }
