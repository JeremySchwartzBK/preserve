// A row of cards that plays by itself, one card along every second, by a transform on the strip that holds them.
// Such a slider keeps going the way it was last sent: after a drag back (the capture's own passes drag rows before
// the recorder comes to them) it plays backwards. The recorder then saw second card,
// first, last, and so on, and the copy opened one card along and played backwards (Little Big Bikes' phone page,
// Shopify round 5, 2026-12-26). The round is put in the order a visitor sees, from the first card.
// Usage: node test-gallery-timer-order.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordGalleries, SELF_ROWS_ARM } = await import('./capture.mjs');

const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;height:3000px}
.row{position:relative;width:400px;height:220px;margin:100px 0 0 40px;overflow:hidden}.track{display:flex;width:max-content;transition:transform .2s}.card{flex:none;width:400px;height:200px}
</style></head><body><div class="row"><div class="track">${[0, 1, 2, 3, 4].map((i) => `<div class="card" style="background:hsl(${i * 70},60%,60%)">Card ${i + 1}</div>`).join('')}</div>
<button class="prev" aria-label="Previous slide" onclick="go(i-1);arm()">‹</button><button class="next" aria-label="Next slide" onclick="go(i+1);arm()">›</button></div>
<script>var i=0,dir=1,t,tr=document.querySelector('.track');function go(k){i=(k+5)%5;tr.style.transform='translateX('+(-400*i)+'px)'}
function arm(){clearInterval(t);t=setInterval(function(){go(i+dir)},1000)}arm();</script></body></html>`;
const b = await launch();
try {
  const rec = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html); await p.evaluate(SELF_ROWS_ARM);
    await p.evaluate(() => { go(2); dir = -1; arm(); });   // as a pass before the recorder leaves it: sent backwards, standing on a later card
    const all = await recordGalleries(p, { watchMs: 4000, maxSteps: 10, maxMs: 30000 });
    const r = all.find((x) => x.steps >= 5) || {};
    const xs = await p.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); const c = g && JSON.parse(g.getAttribute('data-pv-gal'));
      return c ? c.steps.map((st) => { const t = st.find((s) => /^track/.test(s[0])); const m = t && /translateX\((-?[\d.]+)px\)/.exec(t[1]); return m ? +m[1] : null; }) : null; });
    await p.close(); return [r, xs, all];
  };
  const [r, xs, all] = await rec('');
  assert.equal(r.how, 'timer', 'recorded as one that plays by itself: ' + JSON.stringify(all));
  assert.deepEqual(xs, [0, -400, -800, -1200, -1600], 'the round goes forwards from the first card: ' + JSON.stringify([xs, r]));
  assert.ok(r.reversed, 'and says it was turned round: ' + JSON.stringify(r));
  const [, xs2] = await rec('timerOrder');
  assert.notDeepEqual(xs2, [0, -400, -800, -1200, -1600], 'with the rule off it is kept as found, backwards: ' + JSON.stringify(xs2));
  // A ring of slides placed by their own shares of the row, the first carried round to the far end when the strip gets
  // there, whose arrows answer the pointer going down and up and not a click made by script (Flickity 1; Hazlewood's
  // opening pictures, Shopify held-back run 2, 2026-12-27). Playing by itself it is recorded from the first slide;
  // not playing, by its arrows, pressed as a finger would.
  const ring = (auto) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;height:3000px}
.row{position:relative;width:400px;height:220px;margin:100px 0 0 40px;overflow:hidden}.track{position:absolute;width:100%;height:100%;transition:transform .2s}.card{position:absolute;width:400px;height:200px}button{position:absolute;top:80px;width:30px;height:30px;z-index:2}.next{right:0}
</style></head><body><div class="row slideshow"><div class="track">${[0, 1, 2, 3].map((i) => `<div class="card" style="background:hsl(${i * 70},60%,60%);left:${i * 100}%">Card ${i + 1}</div>`).join('')}</div>
<button class="prev" aria-label="Previous slide">‹</button><button class="next" aria-label="Next slide">›</button></div>
<script>var i=0,t,tr=document.querySelector('.track'),K=[].slice.call(tr.children);function go(k){i=(k+4)%4;K[0].style.left=i===3?'400%':'0%';K.forEach(function(e,j){e.className='card'+(j===i?' is-selected':'')});tr.style.transform='translateX('+(-100*i)+'%)'}
['prev','next'].forEach(function(n,k){var b=document.querySelector('.'+n),d=0;b.addEventListener('pointerdown',function(){d=1});b.addEventListener('pointerup',function(){if(d){d=0;go(i+(k?1:-1))}})});
go(2);if(${auto})t=setInterval(function(){go(i+1)},1000)</script></body></html>`;
  const ringRec = async (auto, off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(ring(auto)); await p.evaluate(SELF_ROWS_ARM);
    await recordGalleries(p, { watchMs: 2500, maxSteps: 10, maxMs: 30000 });
    const o = await p.evaluate(() => { const g = document.querySelector('[data-pv-gal]'), c = g && JSON.parse(g.getAttribute('data-pv-gal')); return c && { on: c.steps.map((st) => st.filter((s) => /^card/.test(s[0])).findIndex((s) => /is-selected/.test(s[0]))), whole: !!(c.sf || c.kc) }; });
    await p.close(); return o;
  };
  assert.deepEqual(await ringRec(true), { on: [0, 1, 2, 3], whole: true }, 'a ring that plays by itself is recorded from its first slide, and its strip and slides are not both moved');
  assert.notEqual((await ringRec(true, 'timerRing'))?.on[0], 0, 'with that rule off it opens where the recorder found it');
  assert.equal((await ringRec(false))?.on.length, 4, 'one that only its arrows move, by a press and not a click, is recorded');
  assert.ok(!((await ringRec(false, 'arrowsTapped'))?.on.length >= 4), 'with that rule off it is not');
  // Every slide rests as long as live's, the one the recording began on too (Yellowbox's photo strip, 2026-12-28):
  // begun at three places within a rest, the rounds all keep the same even pace.
  delete process.env.PRESERVE_OFF;
  const paces = await Promise.all([0, 700, 1500].map(async (late) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html.replace('},1000)', '},2200)')); await p.evaluate(SELF_ROWS_ARM); await p.waitForTimeout(late);
    await recordGalleries(p, { watchMs: 6000, maxSteps: 10, maxMs: 40000 });
    const o = await p.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); return g && JSON.parse(g.getAttribute('data-pv-gal')).dt; }); await p.close(); return o; }));
  for (const d of paces) assert.ok(d && d.length === 5 && Math.min(...d) > 1700 && Math.max(...d) < 2900, 'an even pace: ' + JSON.stringify(paces));
  console.log('gallery timer order: ok');
} finally { delete process.env.PRESERVE_OFF; await b.close(); }
