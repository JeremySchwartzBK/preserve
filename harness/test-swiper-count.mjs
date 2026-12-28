// The number of the slide on show and the line that fills while it stands, both kept by the site's own code beside a
// Swiper slideshow, follow the slides in the copy as well (Bumbede, 2026-12-28). A number that never changes is left.
// Usage: node test-swiper-count.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordSwiperCounts } = await import('./swiper-count.mjs');
const { SLIDER_SCRIPT } = await import('./build.mjs');
const page = (body) => `<!doctype html><style>.swiper{width:600px;overflow:hidden}.swiper-slide{height:60px}#line{display:block;width:0;height:4px;background:#000}</style><section><div class="swiper swiper-initialized" data-pv-swiper='${JSON.stringify({ id: 0, effect: 'fade', speed: 100, loop: true, autoplay: 900, spv: 1, gap: 0 })}'><div class="swiper-wrapper">${['a', 'b'].map((x, i) => `<div class="swiper-slide${i ? '' : ' swiper-slide-active'}">${x}</div>`).join('')}</div><b id="n">01</b><i>01</i><span style="display:block;width:100px"><span id="line"></span></span><b>02</b></div></section>${body}`;
// The site: a stand-in for Swiper, the number and the line kept by its own code.
const site = `<script>{const el=document.querySelector('.swiper'),w=el.swiper={params:{loop:true,speed:200,autoplay:{delay:2000}},slides:[...el.querySelectorAll('.swiper-slide')],realIndex:0,slideToLoop(k){w.realIndex=k;document.getElementById('n').textContent='0'+(k+1)}};document.getElementById('line').animate([{width:'0%'},{width:'100%'}],{duration:2200,fill:'forwards'})}</script>`;
const b = await launch();
try {
  const p = await b.newPage(); await p.setContent(page(site)); const got = await recordSwiperCounts(p);
  assert.deepEqual(got, { numbers: 1, lines: 1 }); assert.equal(await p.evaluate(() => document.getElementById('n').textContent), '01', 'left on the slide it was on');
  const marks = await p.evaluate(() => [document.getElementById('n').getAttribute('data-pv-swn'), document.getElementById('line').getAttribute('data-pv-swf'), document.querySelector('i').hasAttribute('data-pv-swn')]); assert.equal(marks[0], '2'); assert.equal(marks[2], false);
  const run = async (kept) => { const q = await b.newPage(); await q.setContent(page('').replace('id="n"', kept ? 'id="n" data-pv-swn="2"' : 'id="n"').replace('id="line"', kept ? `id="line" data-pv-swf='${marks[1].replace('2200', '900')}'` : 'id="line"') + SLIDER_SCRIPT);
    const r = await q.evaluate(async () => { const s = new Set(); let most = 0, falls = 0, last = 0; for (let t = performance.now(); performance.now() - t < 3500;) { const w = document.getElementById('line').offsetWidth, k = [...document.querySelectorAll('.swiper-slide')].findIndex((e) => e.classList.contains('swiper-slide-active')); s.add(k + ':' + document.getElementById('n').textContent); most = Math.max(most, w); if (w < last - 30) falls++; last = w; await new Promise(requestAnimationFrame); } return [[...s].sort(), most > 60, falls >= 1]; }); await q.close(); return r; };
  assert.deepEqual(await run(true), [['0:01', '1:02'], true, true]); assert.deepEqual(await run(false), [['0:01', '1:01'], false, false]);
  console.log('swiper count: ok');
} finally { await b.close(); }
process.exit(0);
