// A carousel the site set to glide without pause (Swiper autoplay with a delay of nothing, at an even pace) glides in
// the copy and never ends: Beachapalooza's photo strip stood still (gap row 165, 2026-12-11; five of Vative's 34 sites
// carry one), saved as "no autoplay". Capture records it as "flow" with its direction, and a count of slides written
// as text ("1") as a count; our slider script moves the row at the site's pace, brings each slide round again, follows
// the window's width, and runs the other way where the site did. One set at an uneven pace stays plain autoplay.
// The add-on's own slider code (and the call that starts it) is not kept in the copy as owner code: run again on the
// saved page it added the header's height above the first slide. Usage: node test-swiper-flow.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import * as cheerio from 'cheerio';
import { SLIDER_SCRIPT, ownerScriptKind } from './build.mjs';

const row = (id, ease) => `<div class="swiper swiper-initialized" id="${id}"><div class="swiper-wrapper" style="transform:translate3d(-333px,0px,0px);transition-duration:2000ms;transition-timing-function:${ease}"><div class="swiper-slide swiper-slide-active" style="width:800px">A</div><div class="swiper-slide" style="width:800px">B</div></div></div>`;
const html = `<!doctype html><html><head><style>body{margin:0}.swiper{width:100%;overflow:hidden}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;height:50px}</style></head><body>
${row('a', 'linear')}${row('b', 'linear')}${row('c', 'ease')}
<script>
var set = function (id, rev) { document.getElementById(id).swiper = { params: { effect: 'slide', speed: 2000, loop: true, slidesPerView: '1', allowTouchMove: false, autoplay: { enabled: true, delay: 0, reverseDirection: rev }, breakpoints: { 0: { slidesPerView: '1' }, 767: { slidesPerView: '1' } } } }; };
set('a', false); set('b', true); set('c', false);
</script></body></html>`;
{ const $ = cheerio.load(`<body><script id="def">window.SKSectionSlider=(e,t,i,n)=>{document.querySelectorAll(e)}</script><script id="call">(function(){var init=()=>{window.SKSectionSlider('section[data-section-id="a"]',2,'SectionSlider',{})};setTimeout(init,100)})();</script><script id="own">var t=document.querySelector('h1');if(t)t.textContent=t.textContent.toUpperCase()</script></body>`);
  assert.deepEqual(['def', 'call', 'own'].map((id) => ownerScriptKind($, $('#' + id)[0], new Set())), [null, null, 'plain'], 'the add-on\'s slider code and its start-up call are dropped; the owner\'s own code is kept'); }
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 400 } }); await page.setContent(html);
await page.evaluate(`(${snapshotDom})()`);
const cfg = await page.evaluate(() => ['a', 'b', 'c'].map((id) => JSON.parse(document.getElementById(id).getAttribute('data-pv-swiper'))));
assert.deepEqual([cfg[0].flow, cfg[0].autoplay, cfg[0].spv], [{ rev: 0 }, 0, 1], 'gliding is recorded, and "1" slide a view is a count: ' + JSON.stringify(cfg[0]));
assert.deepEqual(cfg[1].flow, { rev: 1 }, 'with its direction');
assert.deepEqual([cfg[2].flow, cfg[2].autoplay], [undefined, 2000], 'an uneven pace is plain autoplay, slide after slide');

// The copy: the page as saved, the carousel no longer run by the site.
const copy = await page.evaluate(() => { document.querySelectorAll('.swiper').forEach((e) => { delete e.swiper; }); document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
const p = await browser.newPage({ viewport: { width: 800, height: 400 } });
await p.setContent('<!doctype html>' + copy.replace('</body>', SLIDER_SCRIPT + '</body>')); await p.waitForTimeout(300);
const at = () => p.evaluate(() => ['a', 'b'].map((id) => { const s = document.getElementById(id), w = s.clientWidth; return { w, t: performance.now(), sl: [...s.querySelectorAll('.swiper-slide')].map((e) => Math.round(e.getBoundingClientRect().left)), cover: [1, w / 2, w - 2].every((x) => { const e = document.elementFromPoint(x, s.getBoundingClientRect().top + 5); return e && e.closest('.swiper-slide'); }) }; }));
const s0 = await at(); await p.waitForTimeout(700); const s1 = await at();
const v = (s1[0].sl[0] - s0[0].sl[0]) / (s1[0].t - s0[0].t) * 1000;
assert.ok(v < -340 && v > -460, `the row glides at the site's pace, one 800 px slide in 2 s (-400 px/s): ${v.toFixed(0)}`);
assert.ok(s1[1].sl[0] > s0[1].sl[0] || s1[1].sl[1] > s0[1].sl[1], 'the reversed one glides the other way: ' + JSON.stringify([s0[1].sl, s1[1].sl]));
// Over more than one full round the row is never empty anywhere.
let gaps = 0; for (let k = 0; k < 24; k++) { await p.waitForTimeout(200); const s = await at(); if (!s[0].cover || !s[1].cover) gaps++; }
assert.equal(gaps, 0, 'slides come round again: no empty stretch in over a full round');
await p.setViewportSize({ width: 500, height: 400 }); await p.waitForTimeout(400);
const n0 = await at(); await p.waitForTimeout(500); const n1 = await at();
const w = await p.evaluate(() => document.querySelector('#a .swiper-slide').offsetWidth);
assert.equal(w, 500, 'a narrower window: each slide takes the row\'s new width');
const v2 = (n1[0].sl[0] - n0[0].sl[0]) / (n1[0].t - n0[0].t) * 1000;
assert.ok((v2 < -200 && v2 > -300) || n1[0].sl[0] > n0[0].sl[0], `and it goes on gliding, one 500 px slide in 2 s: ${v2.toFixed(0)}`);
assert.ok(n1[0].cover, 'still with no empty stretch');
await browser.close();
console.log('swiper-flow: ok');
