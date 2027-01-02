// Pickers read on a busy machine: each dot's slide comes 700 ms after the press, so at the usual rest every dot seems
// to bring the slide before it, and one dot (the third) is not read at all. A second, slower pass reads them, and the
// one that matched nothing gets its place from the order the others keep. SoccerMaxx's fourteen hero dots were kept
// when the recorder ran alone and lost in a full capture (Shopify working set, 2026-12-25).
// Usage: node test-gallery-pickers-slow.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const N = 5;
const SITE = `<script id="site">
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide')), dots = [].slice.call(document.querySelectorAll('.slideDot'));
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { if (j === i) e.setAttribute('data-seen', ''); e.className = 'slide' + (j === i ? ' sqs-active-slide' : '') + (e.hasAttribute('data-seen') ? ' seen' : ''); e.style.opacity = j === i ? '1' : '0'; }); }
document.querySelector('[data-next]').onclick = function () { show(i + 1); };
document.querySelector('[data-previous]').onclick = function () { show(i - 1); };
dots.forEach(function (d, k) { d.onclick = function () { if (k === 2) return; setTimeout(function () { show(k); }, 700); }; });
setInterval(function () { dots.forEach(function (d, k) { d.classList.toggle('active-slide', k === i); }); }, 50);
</script>`;
const html = `<!doctype html><body style="margin:0"><div id="block-hero" class="sqs-block" style="position:relative;width:900px">
<div class="sqs-gallery-container" style="position:relative;width:900px;height:400px">
${Array.from({ length: N }, (_, j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="position:absolute;inset:0;opacity:${j ? 0 : 1};background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10"><b data-pv-reveal="{}">Slide ${j + 1}</b></div>`).join('')}
<button data-previous style="position:absolute;left:0;bottom:0">Prev</button><button data-next style="position:absolute;right:0;bottom:0">Next</button>
</div>
<div class="customSlideButtons">${Array.from({ length: N }, (_, j) => `<button class="slideDot${j ? '' : ' active-slide'}" data-slideindex="${j}" aria-label="Slide ${j + 1}" style="width:20px;height:20px"><i data-pv-reveal="{}">·</i></button>`).join('')}</div>
</div><style>.slideDot.active-slide{background:gold}</style>${SITE}</body>`;

const b = await launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page.setContent(html); await page.waitForTimeout(300); await page.evaluate(() => { window.__pvDbgPick = 1; });
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 14, maxMs: 40000 });
const g = out.find((r) => r.kind !== undefined && r.steps);
assert.ok(g && g.join === N, 'the round joins after the last slide: ' + JSON.stringify(out));
assert.deepEqual(g.pick, [5, 6, 7, 8, 9], 'each picker has its slide of the round, the unread one by its place: ' + JSON.stringify(g));
assert.deepEqual([g.pickSlow, g.pickFilled], [1, 1], 'read on the slower pass, one filled in');
const held = (p) => p.evaluate(() => [document.querySelectorAll('.slideDot [data-pv-reveal]').length, document.querySelectorAll('.slide b[data-pv-reveal]').length > 0]);
assert.deepEqual(await held(page), [0, true], 'what is drawn inside a dot is not held for an entrance (Yellowbox); the words on a slide still are');
const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
const c = await b.newPage({ viewport: { width: 1100, height: 700 } });
await c.setContent(copy); await c.waitForTimeout(300);
const on = () => c.evaluate(() => [...document.querySelectorAll('.slide')].findIndex((e) => e.classList.contains('sqs-active-slide')));
assert.equal(await on(), 0);
await c.click('.slideDot >> nth=2'); await c.waitForTimeout(400);
assert.equal(await on(), 2, 'the third dot goes to the third slide');
await c.click('.slideDot >> nth=1'); await c.waitForTimeout(400);
assert.equal(await on(), 1, 'and the second to the second');
await c.click('[data-next]'); await c.waitForTimeout(400);
assert.equal(await on(), 2, 'the arrow goes on from there');
process.env.PRESERVE_OFF = 'pickerOrder,stagedFade,markTurns';
const p2 = await b.newPage({ viewport: { width: 1100, height: 700 } });
await p2.setContent(html); await p2.waitForTimeout(300);
const out2 = await recordGalleries(p2, { watchMs: 1500, maxSteps: 14, maxMs: 40000 });
assert.equal(out2.find((r) => r.steps)?.pick, undefined, 'with the rule off no picker is kept, as before');
assert.equal((await held(p2))[0], N, 'with the rule off the dots keep theirs');
// A slideshow that plays by itself and has moved on by the time each press is read, every time: each label seems to bring
// the slide after its own (Sharge's hero, 2026-12-30). The site's own mark on its labels, in the recorded steps, says better.
const selfHtml = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;height:3000px}.hero{position:relative;width:1000px;height:500px}
.hs{position:absolute;inset:0;opacity:0}.hs.on{opacity:1}.dots{position:absolute;bottom:10px;left:10px;z-index:3}.dot{width:14px;height:14px;margin:4px;border:0;background:#fff8}.dot[aria-current="true"]{background:#fff}</style></head><body>
<div class="hero"><div class="track">${[0, 1, 2, 3].map((j) => `<div class="hs${j ? '' : ' on'}" style="background:hsl(${j * 80},60%,60%)">Offer ${j + 1}</div>`).join('')}</div>
<div class="dots"><button aria-label="Previous slide" onclick="show(i-1);arm()">‹</button><button aria-label="Next slide" onclick="show(i+1);arm()">›</button>${[0, 1, 2, 3].map((j) => `<button class="dot" aria-current="${j === 0}" aria-label="Show slide ${j + 1}"></button>`).join('')}</div></div>
<script id="site">var i=0,T,S=[].slice.call(document.querySelectorAll('.hs')),D=[].slice.call(document.querySelectorAll('.dot'));
function show(k){i=(k+4)%4;S.forEach(function(e,j){e.classList.toggle('on',j===i)});D.forEach(function(d,j){d.setAttribute('aria-current',String(j===i))})}
function arm(){clearInterval(T);T=setInterval(function(){show(i+1)},3000)}
D.forEach(function(d,k){d.onclick=function(){show(k);clearInterval(T);setTimeout(function(){show(k+1);arm()},150)}});arm()</script></body></html>`;
const self = async (off) => { process.env.PRESERVE_OFF = off; const q = await b.newPage({ viewport: { width: 1100, height: 700 } }); await q.setContent(selfHtml); await q.waitForTimeout(300);
  const o = await recordGalleries(q, { watchMs: 8000 }); const c2 = await b.newPage({ viewport: { width: 1100, height: 700 } });
  await c2.setContent((await q.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>')); await c2.waitForTimeout(300);
  const at = () => c2.evaluate(() => [...document.querySelectorAll('.hs')].findIndex((e) => +getComputedStyle(e).opacity > 0.5)), r = [await at()];
  for (const k of [2, 1, 0]) { await c2.click(`.dot >> nth=${k}`); await c2.waitForTimeout(500); r.push(await at()); } await q.close(); await c2.close(); return { r, g: o.find((x) => x.steps) }; };
const own = await self(''), was = await self('picksMarked');
assert.deepEqual(own.r, [0, 2, 1, 0], 'it opens on the first slide and each label brings its own: ' + JSON.stringify(own));
assert.notDeepEqual(was.r, [0, 2, 1, 0], 'with the rule off each label brings another slide: ' + JSON.stringify(was));
// Dots lit a beat off their slides by the site itself, the first for two slides and the third for none, each bringing up its
// own when pressed: the copy lights the dot of the slide on show, one at a time (Little Big Bikes, 2027-01-01).
process.env.PRESERVE_OFF = '';
const off = html.replace(/<script id="site">[\s\S]*?<\/script>/, `<script id="site">var i = 0, L = [0, 0, 1, 3, 4], sl = [].slice.call(document.querySelectorAll('.slide')), dots = [].slice.call(document.querySelectorAll('.slideDot'));
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { e.className = 'slide' + (j === i ? ' sqs-active-slide' : ''); e.style.opacity = j === i ? '1' : '0'; }); setTimeout(function () { dots.forEach(function (d, k) { d.classList.toggle('is-primary', k === L[i]); }); }, 300); }
var t; function play() { clearInterval(t); t = setInterval(function () { show(i + 1); }, 2000); } dots.forEach(function (d, k) { d.onclick = function () { show(k); play(); }; }); show(0); play();</script>`).replace(/<button data-previous[\s\S]*?Next<\/button>\s*<\/div>/, '').replace('</body>', '</div></body>').replace('class="customSlideButtons"', 'class="customSlideButtons" style="position:absolute;left:0;bottom:0"').replace(' active-slide"', '"');
const lights = async (rulesOff) => {
  process.env.PRESERVE_OFF = rulesOff; const p = await b.newPage({ viewport: { width: 1100, height: 700 } }); await p.setContent(off); await p.waitForTimeout(300);
  const r = (await recordGalleries(p, { watchMs: 5000, maxSteps: 14, maxMs: 40000 })).find((x) => x.steps), q = await b.newPage({ viewport: { width: 1100, height: 700 } });
  await q.setContent((await p.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>')); await q.waitForTimeout(300);
  const o = new Set(); let last = '', held = 0; for (let t = 0; t < 60; t++) { await q.waitForTimeout(200); const now = (await q.evaluate(() => [[...document.querySelectorAll('.slide')].findIndex((e) => e.classList.contains('sqs-active-slide')), ...[...document.querySelectorAll('.slideDot')].map((e, j) => (e.classList.contains('is-primary') ? j : -1)).filter((j) => j >= 0)].join())); held = now === last ? held + 1 : 0; last = now; if (held === 4) o.add(now); }
  await p.close(); await q.close(); return [[...o].sort().join(' '), r];
};
const [good, rec] = await lights(''); assert.equal(good, '0,0 1,1 2,2 3,3 4,4', JSON.stringify(rec)); assert.ok(rec.dotsByPress, JSON.stringify(rec));
assert.notEqual((await lights('dotsByPress'))[0], good, 'without the rule they stay off');
await b.close();
console.log('gallery pickers slow: ok');
