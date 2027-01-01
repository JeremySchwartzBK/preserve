// Tabs whose panels stand side by side on a strip (tab-slides.mjs): the live page is asked whether a swipe changes the
// tab and is left as it was; the copy stands each panel in its place at any window width and answers a swipe.
// Usage: node test-tab-slides.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { recordTabSlides, slidesIn, TAB_SLIDE_SCRIPT } from './tab-slides.mjs';
const D = [1, 2].map((k) => ({ k: 'c', t: ['t' + k], ch: { t0: { c: [[], ['active']], a: { 'aria-selected': ['true', 'false'] } }, ['t' + k]: { c: [['active'], []], a: { 'aria-selected': ['false', 'true'] } }, strip: { s: { transform: ['translateX(0px)', `translateX(-${600 * k}px)`], height: ['200px', 200 + 100 * k + 'px'] } } } }));
const g = slidesIn(D)[0];
assert.equal(g.lit, 't0'); assert.deepEqual(g.states.map((s) => [s[1], s[2]]), [[-600, 't1'], [-1200, 't2']]);
assert.deepEqual(slidesIn([{ k: 'c', t: ['a'], ch: { b: { s: { transform: ['none', 'rotate(45deg)'] } } } }]), [], 'a turned icon is no strip');
const HTML = (swipes) => `<!doctype html><body style="margin:0"><style>#box{overflow:hidden;width:60vw}#s{display:flex;transform:translateX(0px);height:200px}#s>div{flex:0 0 100%}#s p{margin:0}</style>
${[0, 1, 2].map((i) => `<button data-pv-at="t${i}" ${i ? '' : 'class="active"'}>Tab ${i + 1}</button>`).join('')}<div id="box"><div id="s" data-pv-at="strip" style="transform:translateX(0px);height:200px">${[0, 1, 2].map((i) => `<div><p style="height:${200 + 100 * i}px">Panel ${i + 1}</p></div>`).join('')}</div></div><div style="height:1500px"></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(D)}</script><script>
var s=document.getElementById('s'),T=document.querySelectorAll('button'),cur=0;function show(k){cur=k;s.style.transform='translateX(-'+600*k+'px)';s.style.height=200+100*k+'px';T.forEach(function(b,i){b.classList.toggle('active',i===k)})}T.forEach(function(b,i){b.onclick=function(){show(i)}});
${swipes ? "var x0=null;s.onmousedown=function(e){x0=e.pageX};s.onmouseup=function(e){var d=e.pageX-x0;if(Math.abs(d)>50)show(Math.max(0,Math.min(2,cur+(d<0?1:-1))))};" : ''}</script>`;
const b = await launch();
try {
  for (const swipes of [true, false]) {
    const p = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage(); await p.setContent(HTML(swipes));
    const out = await recordTabSlides(p, 'desktop');
    assert.deepEqual(out, { strips: 1, swipes: swipes ? 1 : 0 });
    assert.equal(await p.evaluate(() => cur), 0, 'the live page is back on its first tab');
    const mark = await p.evaluate(() => s.getAttribute('data-pv-slide')), m = JSON.parse(mark);
    assert.deepEqual([m.r, m.lit, m.h, m.sw, m.s.map((q) => q[1])], [0, 't0', 1, swipes ? 1 : undefined, [1, 2]]);
    // The copy, in a wider window than the one it was recorded in.
    const c = await (await b.newContext({ viewport: { width: 1500, height: 700 } })).newPage();
    await c.setContent(HTML(false).replace('data-pv-at="strip"', `data-pv-at="strip" data-pv-slide='${mark}'`) + TAB_SLIDE_SCRIPT);
    const see = () => c.evaluate(() => [[...s.children].findIndex((e) => Math.abs(e.getBoundingClientRect().left - document.getElementById('box').getBoundingClientRect().left) < 1), cur, s.offsetHeight]);
    await c.click('[data-pv-at=t2]'); await sleep(100); assert.deepEqual(await see(), [2, 2, 400], 'the third panel stands in its place');
    await c.setViewportSize({ width: 800, height: 700 }); await sleep(450); assert.deepEqual(await see(), [2, 2, 400], 'and stays there when the window changes');
    await c.click('[data-pv-at=t0]'); await sleep(100); assert.deepEqual(await see(), [0, 0, 200]);
    const drag = async (a, z) => { await c.mouse.move(a, 120); await c.mouse.down(); await c.mouse.move(z, 120, { steps: 6 }); await c.mouse.up(); await sleep(100); return (await see())[1]; };
    assert.equal(await drag(400, 100), swipes ? 1 : 0, 'a swipe moves on only where the live page did');
    if (swipes) { assert.equal(await drag(400, 380), 1, 'a nudge does not'); assert.deepEqual(await see(), [1, 1, 300]); assert.equal(await drag(100, 400), 0); assert.equal(await drag(100, 400), 0, 'no further than the first'); assert.deepEqual(await see(), [0, 0, 200]); }
  }
  console.log('tab slides: ok');
} finally { await b.close(); }
