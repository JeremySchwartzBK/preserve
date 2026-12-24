// The dots of a slideshow that plays by itself and changes in stages (the new slide marked a moment after the press,
// then faded in) are read once it has come to rest, as its steps are. Read too soon, each of Lucid Motors' hero dots
// looked like the slide before, none was kept, and pressing them did nothing in the copy (custom-built sites, round 5,
// 2026-12-23). Usage: node test-gallery-pickers-staged.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'any';
const { recordGalleries } = await import('./capture.mjs');

const html = `<!doctype html><style>body{margin:0}.hero-carousel{position:relative;width:900px;height:400px}.s{position:absolute;inset:0;opacity:0;transition:opacity .4s}.s.on{opacity:1}
.s img{width:900px;height:400px;display:block}.dots{position:absolute;left:20px;bottom:20px;display:flex;gap:8px}.dot{width:30px;height:8px}</style>
<div class="hero-carousel">${[0, 1, 2].map((i) => `<div class="s${i ? '' : ' on'}"><img src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='900' height='400'><rect width='900' height='400' fill='${['#c33', '#36c', '#3a6'][i]}'/></svg>`)}"></div>`).join('')}
<div class="dots">${[0, 1, 2].map((i) => `<button class="dot" aria-label="Go to slide ${i + 1}"></button>`).join('')}</div></div><div style="height:1500px"></div>
<script id="owner">var at=0,s=document.querySelectorAll('.s'),d=document.querySelectorAll('.dot'),tm;
function go(k){at=(k+3)%3;s.forEach(function(e,i){e.classList.toggle('leaving',e.classList.contains('on')&&i!==at)});setTimeout(function(){s.forEach(function(e,i){e.classList.toggle('on',i===at);e.classList.remove('leaving')});d.forEach(function(b,i){b.classList.toggle('active',i===at)})},600)}
function arm(){clearInterval(tm);tm=setInterval(function(){go(at+1)},4000)}arm();d[0].classList.add('active');
d.forEach(function(b,i){b.onclick=function(){go(i);arm()}});</script>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 9000, maxSteps: 12, maxMs: 40000 });
  const g = out.find((r) => /carousel/i.test(r.kind || ''));
  assert.ok(g && g.how === 'timer' && g.steps === 3, 'the slideshow is recorded on its timer: ' + JSON.stringify(out));
  assert.ok(Array.isArray(g.pick) && new Set(g.pick).size === 3 && g.pick.every((k) => k >= 0), 'each dot is kept, each for a slide of its own: ' + JSON.stringify(g.pick));
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-gal-pick]').length), 3, 'all three dots are marked for the copy');
  console.log('gallery pickers staged: ok');
} finally { await browser.close(); }
