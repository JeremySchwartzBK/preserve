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
  assert.notEqual((await ringRec(true, 'timerRing,timerMarked'))?.on[0], 0, 'with that rule off it opens where the recorder found it');
  assert.equal((await ringRec(false))?.on.length, 4, 'one that only its arrows move, by a press and not a click, is recorded');
  assert.ok(!((await ringRec(false, 'arrowsTapped'))?.on.length >= 4), 'with that rule off it is not');
  // Photos that fade in one place, playing by themselves, with plain list items for dots, or small photos each round a
  // button of its own, that answer the pointer and not a click made by script (Augustink's product, 2026-12-29).
  const fade = (small, at = 2) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;height:3000px}
.row{position:relative;width:600px;height:420px;margin:60px 0 0 40px}.card{position:absolute;inset:0 0 100px;opacity:0;transition:opacity .2s}.card.is-selected{opacity:1}ol{position:absolute;bottom:0;display:flex;gap:9px;margin:0;padding:0;list-style:none}li{width:10px;height:10px;background:#ccc;cursor:pointer}li.is-selected{background:#000}.thumb{width:80px;height:60px}.thumb button,.thumb img{width:80px;height:60px;padding:0;border:0}
</style></head><body><section class="shopify-section" id="shopify-section-a"><div class="row flickity-enabled"><div class="big flickity-slider">${[0, 1, 2, 3].map((i) => `<div class="card" style="background:hsl(${i * 70},60%,60%)">Card ${i + 1}</div>`).join('')}</div>
<ol>${[0, 1, 2, 3].map((i) => (small ? `<div class="thumb"><button aria-label="Photo"><img alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='6'/%3E"></button><noscript>${'words nobody sees '.repeat(6)}</noscript></div>` : `<li class="dot" aria-label="Page dot ${i + 1}"></li>`)).join('')}</ol></div></section>
<script>var i=0,t,K=[].slice.call(document.querySelectorAll('.card')),D=[].slice.call(document.querySelector('ol').children);function go(k){i=(k+4)%4;[K,D].forEach(function(l){l.forEach(function(e,j){e.classList.toggle('is-selected',j===i)})})}
D.forEach(function(e,j){var d=0;e.addEventListener('pointerdown',function(){d=1});e.addEventListener('pointerup',function(){if(d){d=0;clearInterval(t);go(j)}})});go(${at});t=setInterval(function(){go(i+1)},1000)</script></body></html>`;
  const fadeRec = async (small, off, at) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(fade(small, at)); await p.evaluate(SELF_ROWS_ARM);
    await recordGalleries(p, { watchMs: 2500, maxSteps: 10, maxMs: 30000 });
    const o = await p.evaluate(() => { const g = document.querySelector('[data-pv-gal]'), c = g && JSON.parse(g.getAttribute('data-pv-gal')); return c && { on: c.steps.map((st) => st.filter((s) => /^card/.test(s[0])).findIndex((s) => /is-selected/.test(s[0]))), pick: c.pick || null }; });
    await p.close(); return o;
  };
  const want = { on: [0, 1, 2, 3], pick: [0, 1, 2, 3] };
  const [dots, small] = await Promise.all([fadeRec(false), fadeRec(true)]);
  assert.deepEqual(dots, want, 'fading photos open on the first, and each plain dot is known by its photo');
  assert.deepEqual(small, want, 'and so with small photos for pickers');
  const asFound = (await Promise.all([0, 1, 2].map((at) => fadeRec(false, 'plainPickers,timerMarked', at)))).map((o) => o.on[0]);
  assert.ok(asFound.some((k) => k !== 0), 'and with both off it opens wherever the recorder found it: ' + asFound);
  const noDots = await fadeRec(false, 'plainPickers', 1); assert.deepEqual([noDots.on[0], noDots.pick], [0, null], 'without the dots the mark alone says which photo is the first');
  // Two pictures that say in their settings how long each rests, longer than the recorder's watch, and which stands
  // (Premiata's opening, 2026-12-29): waited for, played at that pace, opened on the first.
  const slow = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(`<!doctype html><style>body{margin:0;height:3000px}.row{position:relative;width:600px;height:400px;overflow:hidden}.x{display:flex;width:200%}.s{width:50%;height:400px;background:#ccd}</style><section class="shopify-section" id="shopify-section-b"><div class="row flickity-enabled" data-auto-rotate="true" data-rotate-frequency="5"><div class="x flickity-slider"><div class="s">One</div><div class="s">Two</div></div><i data-active="true"></i><i data-active="false"></i></div></section>
<script>var i=0,x=document.querySelector('.x'),d=document.querySelectorAll('i');function go(k){i=k%2;x.style.transform='translateX('+(-50*i)+'%)';d.forEach(function(e,j){e.setAttribute('data-active',j===i)})}go(1);setInterval(function(){go(i+1)},5000)</script>`);
    await recordGalleries(p, { watchMs: 1500, maxSteps: 10, maxMs: 40000 });
    const o = await p.evaluate(() => { const g = document.querySelector('[data-pv-gal]'), c = g && JSON.parse(g.getAttribute('data-pv-gal')); return c && [c.auto, c.steps.length, (c.steps[0].find((s) => /translateX/.test(s[1])) || [])[1]]; }); await p.close(); return o; };
  const sl = await slow(); assert.ok(sl && Math.abs(sl[0] - 5000) <= 500 && sl[1] === 2 && /translateX\((-?0)%\)/.test(sl[2]), 'two slow pictures: ' + JSON.stringify(sl));
  assert.ok(!(await slow('statedPace'))?.[0], 'with the rule off they are taken to stand still');
  delete process.env.PRESERVE_OFF;
  // Every slide rests as long as live's, the one the recording began on too (Yellowbox's photo strip, 2026-12-28):
  // begun at three places within a rest, the rounds all keep the same even pace.
  delete process.env.PRESERVE_OFF;
  const paces = await Promise.all([0, 700, 1500].map(async (late) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html.replace('},1000)', '},2200)')); await p.evaluate(SELF_ROWS_ARM); await p.waitForTimeout(late);
    await recordGalleries(p, { watchMs: 6000, maxSteps: 10, maxMs: 40000 });
    const o = await p.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); return g && JSON.parse(g.getAttribute('data-pv-gal')).dt; }); await p.close(); return o; }));
  for (const d of paces) assert.ok(d && d.length === 5 && Math.min(...d) > 1700 && Math.max(...d) < 2900, 'an even pace: ' + JSON.stringify(paces));
  // Dots, one per card, that answer a finger and no press made by script (Little Big Bikes' press quotes): the strip's own
  // lengths say which card each dot stands for. Switched off, none of them does anything in the copy.
  const dotted = html.replace('</div>\n<button class="prev"', `</div><div class="dots" style="display:flex">${[0, 1, 2, 3, 4].map(() => '<div class="dot" style="width:12px;height:12px;cursor:pointer"></div>').join('')}</div>\n<button class="prev"`)
    .replace('arm();</script>', "arm();[].forEach.call(document.querySelectorAll('.dot'),function(d,k){d.addEventListener('click',function(e){if(e.isTrusted)go(k)})})</script>");
  for (const off of ['', 'dotsByPlace']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.setContent(dotted); await p.evaluate(SELF_ROWS_ARM);
    const r = (await recordGalleries(p, { watchMs: 4000, maxSteps: 10, maxMs: 30000 })).find((x) => x.steps >= 5) || {}; const n = await p.evaluate(() => document.querySelectorAll('[data-pv-gal-pick]').length); await p.close();
    delete process.env.PRESERVE_OFF;
    if (off) assert.ok(!r.pickPlace, JSON.stringify(r)); else assert.deepEqual([r.pick, r.pickPlace, n], [[0, 1, 2, 3, 4], 1, 5], JSON.stringify(r));
  }
  console.log('gallery timer order: ok');
} finally { delete process.env.PRESERVE_OFF; await b.close(); }
