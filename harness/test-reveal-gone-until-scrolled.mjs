// A part a script takes out of the page (display none, with a start pose) until the page is scrolled to it, and the
// block of colour laid over its place that slides off as it comes in. Teehee Dental (a Webflow site, clean test of
// 2026-12-23): each doctor's and news picture is put in that way by the site's interactions, scaled down from 1.3
// while a block of colour slides off it. The recorder looked only at parts that have a box and are hidden in some way,
// so neither was a candidate: the pictures were simply there in the copy (entrance-missing, its only hold). Now the
// part taken out is looked at from the box that holds it, with what stands beside it there, and both are kept.
// The stand-in page moves them frame by frame from a script, the way such interactions do.
// Usage: node test-reveal-gone-until-scrolled.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';

const live = `<!doctype html><style>body{margin:0}.gap{height:1500px;background:#eee}
.wrap{width:300px;height:200px;margin:0 auto;position:relative;overflow:hidden}.cover{position:absolute;inset:0;background:#0a5;z-index:2}.pic{width:300px;height:200px;background:linear-gradient(#36c,#9cf)}</style>
<div class="gap"></div><div class="wrap" id="w"><div class="cover" id="c" style="display: block;"></div><div class="pic" id="p" style="transform: scale(1.3); display: none;"></div></div><div class="gap"></div>
<script>var w=document.getElementById('w'),c=document.getElementById('c'),p=document.getElementById('p');
new IntersectionObserver(function(es,io){es.forEach(function(x){if(!x.isIntersecting)return;io.disconnect();p.style.display='block';var t0=performance.now();
(function tick(){var k=Math.min(1,(performance.now()-t0)/500);p.style.transform='scale('+(1.3-0.3*k)+')';c.style.transform='translate3d(0px,'+(101*k)+'%,0px)';if(k<1)requestAnimationFrame(tick)})()})},{threshold:.2}).observe(w);</script>`;
process.env.PRESERVE_PLATFORM = 'webflow';
const run = async (off) => {
  process.env.PRESERVE_OFF = off; const { scrollReveals } = await import('./capture.mjs?' + off);
  const browser = await launch(); const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(live); await sleep(300);
  const n = await scrollReveals(page);
  const out = await page.evaluate(() => ({ p: document.getElementById('p').getAttribute('data-pv-reveal'), c: document.getElementById('c').getAttribute('data-pv-reveal'), left: document.querySelectorAll('[data-preserve-rv],[data-preserve-rvg]').length }));
  await browser.close(); return { n, ...out };
};
const on = await run('');
assert.ok(on.p, 'the part taken out until scrolled to is kept as an entrance: ' + JSON.stringify(on));
assert.ok(on.c, 'and so is the block of colour that slides off it');
const p = JSON.parse(on.p), c = JSON.parse(on.c), sc = (t) => (t === 'none' ? 1 : +t.replace(/matrix\(/, '').split(',')[0]);
assert.ok(sc(p.a[0].k[0].transform) > 1.15 && sc(p.a[0].k.at(-1).transform) < 1.01, 'the part comes down from its start pose: ' + on.p.slice(0, 200));
assert.equal(c.a[0].k[0].transform, 'none', 'the block starts in place: ' + on.c.slice(0, 160));
assert.ok(/matrix\(1, 0, 0, 1, 0, 20[0-9]/.test(c.a[0].k.at(-1).transform), 'and ends off its box: ' + JSON.stringify(c.a[0].k.at(-1)));
assert.ok(p.f > 0 && p.f < 0.6 && Math.abs(p.f - c.f) < 0.15, 'both start where the holder comes into the window: ' + p.f + ' ' + c.f);
assert.equal(on.left, 0, 'no working marks are left on the page');
const off = await run('revealGoneToo');
assert.ok(!off.p && !off.c, 'with the rule off neither is looked at, as before');
console.log('reveal gone until scrolled: ok');
process.exit(0);
