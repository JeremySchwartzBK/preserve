// A page that grows while it is scrolled: pictures fetched late and parts a script lays out as they come near make it
// taller than it was when the recorder began. scrollReveals scrolled to where the page ended at the start, so what
// comes in over the last stretch was never seen starting: The Creator Accountant's footer (a Webflow site,
// 2026-12-23) slides in at the bottom of a page that grew 650px on the way down, and was simply there in the copy
// (entrance-missing, its only hold). The recorder now goes to the page's end as it is.
// Usage: node test-reveal-page-grows.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';

const live = `<!doctype html><style>body{margin:0}.gap{height:1400px;background:#eee}#late{height:0}
#foot{height:300px;padding:40px;background:#fafafa}#foot h2{opacity:0;transform:translateX(-40px);transition:opacity .6s,transform .6s}#foot h2.in{opacity:1;transform:none}</style>
<div class="gap"></div><div id="late"></div><div class="gap"></div><footer id="foot"><h2 id="h">Join us</h2></footer>
<script>var grown=0;addEventListener('scroll',function(){if(!grown&&scrollY>600){grown=1;document.getElementById('late').style.height='700px'}});
new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting)x.target.classList.add('in')})},{threshold:.5}).observe(document.getElementById('h'));</script>`;
const run = async (off) => {
  process.env.PRESERVE_OFF = off; const { scrollReveals } = await import('./capture.mjs?' + off);
  const browser = await launch(); const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(live); await sleep(300);
  const h0 = await page.evaluate(() => document.documentElement.scrollHeight);
  await scrollReveals(page);
  const out = await page.evaluate(() => ({ h: document.documentElement.scrollHeight, rv: document.getElementById('h').getAttribute('data-pv-reveal') }));
  await browser.close(); return { h0, ...out };
};
const on = await run('');
assert.ok(on.h - on.h0 === 700, 'the page grew on the way down: ' + JSON.stringify([on.h0, on.h]));
assert.ok(on.rv, 'the footer heading is kept as an entrance');
const a = JSON.parse(on.rv).a[0];
assert.ok(a.d > 400 && a.d < 800, 'with its own timing: ' + on.rv.slice(0, 200));
const off = await run('revealsToEnd');
assert.equal(off.rv, null, 'with the rule off the recorder stops short of it, as before');
console.log('reveal page grows: ok');
process.exit(0);
