// A reviews row that draws only the cards near the one in front and adds cards as it goes (lazy-slides.mjs): the saved
// page holds every card once and full, the row stands on its first card again, and its arrow is no recorded press.
// Usage: node test-lazy-slides.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { lazySlides, fillSlides } from './lazy-slides.mjs';
const HTML = `<!doctype html><body style="margin:0"><style>.swiper{overflow:hidden;width:360px}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 360px;height:200px}</style>
<div id="box"><button aria-label="Previous review">&lt;</button><div class="swiper swiper-initialized" id="r"><div class="swiper-wrapper"></div></div><button aria-label="Next review" id="next">&gt;</button></div>
<div class="swiper swiper-initialized" id="plain"><div class="swiper-wrapper">${'<div class="swiper-slide">A plain card with words enough</div>'.repeat(3)}</div></div><script>
var el=document.getElementById('r'),wr=el.firstChild,total=9;function add(n){for(var i=0;i<n&&wr.children.length<total;i++){var d=document.createElement('div');d.className='swiper-slide';d.innerHTML='<div class="in"></div>';wr.appendChild(d)}}
function draw(){[].forEach.call(wr.children,function(d,i){d.firstChild.innerHTML=Math.abs(i-w.activeIndex)<=1?'<p>Review number '+(i+1)+', a kind word about the work</p>':''})}
var w=el.swiper={params:{loop:false},activeIndex:0,get slides(){return [].slice.call(wr.children)},slideNext:function(){w.slideTo(w.activeIndex+1)},slideTo:function(i){w.activeIndex=Math.max(0,Math.min(wr.children.length-1,i));if(w.activeIndex>wr.children.length-3)setTimeout(function(){add(3);draw()},60);draw()}};
add(4);draw();document.getElementById('next').onclick=function(){w.slideNext()};var P=document.getElementById('plain'),moves=0;P.swiper={params:{loop:false},activeIndex:0,slides:[].slice.call(P.firstChild.children),slideNext:function(){moves++},slideTo:function(){moves++}};</script></body>`;
const b = await launch();
try {
  const read = async (off, afresh) => {
    if (off) process.env.PRESERVE_OFF = 'lazySlides'; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage(); await p.setContent(HTML);
    const r = await lazySlides(p, { wait: 120 }), at = await p.evaluate(() => w.activeIndex); if (afresh) await p.evaluate(() => { while (wr.children.length > 4) wr.lastChild.remove(); w.activeIndex = 0; draw(); }); await fillSlides(p); delete process.env.PRESERVE_OFF;
    const o = await p.evaluate(() => ({ cards: [...document.querySelectorAll('#r .swiper-slide')].map((e) => (e.textContent.match(/number (\d+)/g) || []).join()), moves, next: !!window.__pvRowArrows?.has(document.getElementById('next')) })); await p.close(); return { r, at, ...o };
  };
  const on = await read();
  // (afresh: the add-on starts its row again with its first four cards before the page is saved)
  assert.deepEqual(on.cards, Array.from({ length: 9 }, (_, i) => 'number ' + (i + 1)), 'every card once, and full: ' + JSON.stringify(on.cards));
  assert.deepEqual((await read(false, true)).cards, on.cards, 'the cards added on the way are there though the row was started afresh');
  assert.equal(on.at, 0, 'the row is back on its first card'); assert.ok(on.next, 'its arrow is known as its own');
  assert.equal(on.moves, 0, 'a row whose cards are all there is not touched');
  assert.deepEqual(on.r, [{ cards: 9, first: 4, held: 9 }]);
  assert.deepEqual((await read(true)).cards, ['number 1', 'number 2', '', ''], 'with the rule off the row is saved as it stood');
  console.log('lazy slides: ok');
} finally { await b.close(); }
