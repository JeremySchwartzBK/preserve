// A slideshow whose own script sizes its slides from the window in px (a fade slideshow: every slide as wide as the
// frame, pulled back over the first by a negative left), saved with both a gallery recording and a width table
// (capture.mjs recordGalleries + widthSizes). The gallery player put the recorded px width back on every slide change
// and the width table then took the slide for someone else's, so at any window wider than the capture's the slides
// stayed at the capture's width (a photographer's opening slideshow on a phone, first-copy fix of 2026-12-17). A row
// of cards on a sliding track had the opposite fault: the player scaled a width the table had already set for the
// window, so the cards came out the wrong size at any other width (a case-card row, same day).
// Now a value the width table has had on a part stays the table's when another of our scripts writes it back, and the
// gallery player leaves such values unscaled and hands the part to the table.
// Usage: node test-width-gallery.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { recordGalleries, widthSizes } from './capture.mjs';
import { WIDTH_SIZES_SCRIPT, GALLERY_SCRIPT } from './build.mjs';

const N = 4;
const BODY = `<style>body{margin:0}#show{width:60%;margin:20px auto;position:relative}#show .slick-list{overflow:hidden}#show .slick-track{display:block;overflow:hidden}
#show .slick-slide{float:left;height:240px;position:relative;opacity:0;transition:opacity .3s linear}#show .slick-slide div{height:240px}
#row{width:80%;margin:20px auto;position:relative}#row .slick-list{overflow:hidden}#row .slick-track{display:flex;transition:transform .3s}#row .card{flex:none;height:120px}#row .card div{margin:6px;height:108px;background:#8ac}</style>
<div id="show" class="slick-slider slick-initialized"><div class="slick-list"><div class="slick-track">
${Array.from({ length: N }, (_, j) => `<div class="slick-slide${j ? '' : ' slick-current slick-active'}" aria-hidden="${j ? 'true' : 'false'}"><div style="background:hsl(${j * 80},60%,55%)">Slide ${j + 1}</div></div>`).join('')}
</div></div></div>
<div id="row" class="sliderBox slick-slider slick-initialized"><div class="slick-list"><div class="slick-track" style="transform:translate3d(0px,0px,0px)">
${Array.from({ length: 8 }, (_, j) => `<div class="card slick-slide${j ? '' : ' slick-current'}"><div>Card ${j + 1}</div></div>`).join('')}
</div></div><button class="slick-arrow slick-prev" aria-label="Previous">&lt;</button><button class="slick-arrow slick-next" aria-label="Next">&gt;</button></div>`;
const SITE = `<!doctype html><body>${BODY}<script>
var cur=0,S=[].slice.call(document.querySelectorAll('#show .slick-slide')),T=document.querySelector('#show .slick-track');
function lay(){var w=document.querySelector('#show .slick-list').offsetWidth;T.style.width=(w*S.length)+'px';S.forEach(function(s,j){s.style.width=w+'px';s.style.left=(-j*w)+'px';s.style.opacity=j===cur?'1':'0'})}
function next(){S[cur].classList.remove('slick-current','slick-active');S[cur].setAttribute('aria-hidden','true');cur=(cur+1)%S.length;S[cur].classList.add('slick-current','slick-active');S[cur].setAttribute('aria-hidden','false');lay()}
lay();addEventListener('resize',lay);setInterval(next,900);
var ci=0,C=[].slice.call(document.querySelectorAll('#row .card')),K=document.querySelector('#row .slick-track');
function lay2(){var w=document.querySelector('#row .slick-list').offsetWidth/4;C.forEach(function(c){c.style.width=w+'px'});K.style.transform='translate3d('+(-ci*w)+'px,0px,0px)'}
function go(n){C[ci].classList.remove('slick-current');ci=Math.max(0,Math.min(C.length-4,n));C[ci].classList.add('slick-current');lay2()}
lay2();addEventListener('resize',lay2);document.querySelector('#row .slick-next').onclick=function(){go(ci+1)};document.querySelector('#row .slick-prev').onclick=function(){go(ci-1)};
</script></body>`;
const look = () => {
  const l = document.querySelector('#show .slick-list'), r = document.querySelector('#row .slick-list');
  const lw = l && l.getBoundingClientRect().width, rw = r && r.getBoundingClientRect().width;
  return {
    slides: [].map.call(document.querySelectorAll('#show .slick-slide'), (s, j) => [Math.round(s.getBoundingClientRect().width - lw), Math.round(parseFloat(s.style.left) + j * lw)]),
    cards: [].map.call(document.querySelectorAll('#row .card'), (c) => Math.round(c.getBoundingClientRect().width - rw / 4)),
  };
};
const right = (v, why) => { assert.ok(v.slides.every((s) => Math.abs(s[0]) <= 1 && Math.abs(s[1]) <= 1), `${why}: every slide is as wide as the frame and sits over the first (${JSON.stringify(v.slides)})`); assert.ok(v.cards.every((c) => Math.abs(c) <= 1), `${why}: four cards fill the row (${JSON.stringify(v.cards)})`); };

const browser = await launch();
try {
  // One made-up page for each kind (with both on one page the recorder takes only the slideshow that plays by itself).
  for (const kind of ['show', 'row']) {
    const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await live.goto('https://site.test/'); await sleep(300);
    right(await live.evaluate(look), 'the made-up page');
    await live.evaluate((k) => document.getElementById(k === 'show' ? 'row' : 'show').remove(), kind);
    const rec = await recordGalleries(live, { watchMs: 4000, maxSteps: 8, maxMs: 30000 });
    assert.ok(Array.isArray(rec) && rec.length === 1 && rec[0].steps >= 4, `the ${kind} is recorded: ` + JSON.stringify(rec));
    await widthSizes(live, 'desktop');
    const marks = await live.evaluate(() => document.querySelectorAll('.slick-slide[data-pv-ws][data-pv-gi]').length);
    assert.ok(marks >= 3, `the ${kind}'s parts carry a width table as well as their place in the recording: ${marks}`);
    const saved = await live.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.body.innerHTML; });
    for (const w0 of [1440, 1800, 1100]) {
      const copy = await browser.newPage({ viewport: { width: w0, height: 900 } });
      await copy.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body>${saved}${WIDTH_SIZES_SCRIPT}${GALLERY_SCRIPT}</body>` }));
      await copy.goto('https://copy.test/');
      const step = async (why) => { if (kind === 'row') { await copy.click('#row .slick-next'); await sleep(700); } else await sleep(2600); right(await copy.evaluate(look), `${kind} opened at ${w0}, ${why}`); };
      await step('after a slide change');
      for (const w of [1700, 1200]) {
        await copy.setViewportSize({ width: w, height: 900 }); await sleep(400);
        right(await copy.evaluate(look), `${kind} opened at ${w0}, window changed to ${w}`);
        await step(`at ${w} after a slide change`);
      }
      await copy.close();
    }
    await live.close();
  }
  console.log('ok: slides and cards sized from the window keep their size through slide changes at every width');
} finally { await browser.close(); }
