// One picker per slide of the round, where a slideshow's slides never look again as they did before they were first
// shown: three slides recorded as six states (the round joins at the fourth), three dots. They matched neither count
// and did nothing in the copy (SoccerMaxx's hero, fourteen slides and fourteen dots; Shopify working set, 2026-12-22).
// Usage: node test-gallery-pickers-round.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const site = (N) => `<script id="site">
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide')), dots = [].slice.call(document.querySelectorAll('.slideDot'));
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { if (j === i) e.setAttribute('data-seen', ''); e.className = 'slide' + (j === i ? ' sqs-active-slide' : '') + (e.hasAttribute('data-seen') ? ' seen' : ''); e.style.opacity = j === i ? '1' : '0'; }); }
document.querySelector('[data-next]').onclick = function () { show(i + 1); };
document.querySelector('[data-previous]').onclick = function () { show(i - 1); };
dots.forEach(function (d, k) { d.onclick = function () { show(k); }; });
setInterval(function () { dots.forEach(function (d, k) { d.classList.toggle('active-slide', k === i); }); }, 50);
</script>`;
const N = 3, SITE = site(N);
const doc = (N) => `<!doctype html><body style="margin:0"><div id="block-hero" class="sqs-block" style="position:relative;width:900px">
<div class="sqs-gallery-container" style="position:relative;width:900px;height:400px">
${Array.from({ length: N }, (_, j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="position:absolute;inset:0;opacity:${j ? 0 : 1};background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">Slide ${j + 1}</div>`).join('')}
<button data-previous style="position:absolute;left:0;bottom:0">Prev</button><button data-next style="position:absolute;right:0;bottom:0">Next</button>
</div>
<div class="customSlideButtons">${Array.from({ length: N }, (_, j) => `<button class="slideDot${j ? '' : ' active-slide'}" data-slideindex="${j}" aria-label="Slide ${j + 1}" style="width:20px;height:20px">·</button>`).join('')}</div>
</div><style>.slideDot.active-slide{background:gold}</style>${site(N)}</body>`;
const html = doc(N);

const b = await launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 10, maxMs: 30000 });
const g = out.find((r) => r.kind !== undefined && r.steps);
assert.ok(g && g.join === 3, 'the round joins at the fourth state: ' + JSON.stringify(out));
assert.deepEqual(g.pick, [3, 4, 5], 'each picker brings up its slide of the round: ' + JSON.stringify(g.pick));
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-gal-pick]').length), N);
assert.equal(await page.evaluate(() => document.querySelector('.slide').classList.contains('sqs-active-slide')), true, 'left on the first slide');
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
process.env.PRESERVE_OFF = 'picksPerRound';
const p2 = await b.newPage({ viewport: { width: 1100, height: 700 } });
await p2.setContent(html); await p2.waitForTimeout(300);
const o2 = await recordGalleries(p2, { watchMs: 1500, maxSteps: 10, maxMs: 30000 });
assert.ok(!o2.some((r) => r.pick), 'rule off: as before');
// And one that never looks the same twice (each lap leaves something new on a slide), whose dots say which slide is
// current: the round is the last lap by that mark, and each dot is read by it (rule pickByMark; the same store on a busy
// machine, 2026-12-28).
{
  const lapping = (SITE, html) => {
  const site2 = SITE.replace('setInterval(', "var laps = 0, show0 = show; show = function (k) { show0(k); laps++; sl[i].setAttribute('class', sl[i].className + ' lap-' + laps); dots.forEach(function (d, j) { d.setAttribute('aria-current', j === i ? 'true' : 'false'); }); };\nsetInterval(");
  const html2 = html.replace(SITE, site2).replace('Next</button>\n</div>\n', 'Next</button>\n').replace('</div>\n</div><style>', '</div>\n</div></div><style>').replace('<div class="customSlideButtons">', '<div class="customSlideButtons" style="position:absolute;left:200px;bottom:0;z-index:9">').replace(/class="slideDot( active-slide)?"/g, (m, a) => m + ` aria-current="${a ? 'true' : 'false'}"`);
  return html2; };
  const html2 = lapping(SITE, html);
  for (const off of ['', 'pickByMark']) {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1100, height: 700 } }); await p.setContent(html2); await p.waitForTimeout(300);
    const o = await recordGalleries(p, { watchMs: 1500, maxSteps: 8, maxMs: 30000 }); assert.ok(Array.isArray(o), JSON.stringify(o)); const r = o.find((x) => x.steps);
    if (off) assert.equal(r?.join, undefined, 'with the rule off no round is found: ' + JSON.stringify(o));
    else { assert.deepEqual([r.stop, r.join, r.pick], ['round by its own mark', 5, [6, 7, 5]], JSON.stringify(o));
      const d = await b.newPage({ viewport: { width: 1100, height: 700 } }); await d.setContent((await p.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>')); await d.waitForTimeout(300);
      for (const k of [2, 0, 1]) { await d.click(`.slideDot >> nth=${k}`); await d.waitForTimeout(400); assert.equal(await d.evaluate(() => [...document.querySelectorAll('.slide')].findIndex((e) => e.classList.contains('sqs-active-slide'))), k, 'dot ' + (k + 1)); } await d.close(); }
    await p.close();
  }
  delete process.env.PRESERVE_OFF;
  // A long round stopped by the count before its second lap was over: eight slides, fourteen states.
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } }); await p.setContent(lapping(site(8), doc(8))); await p.waitForTimeout(300);
  const r = (await recordGalleries(p, { watchMs: 1500, maxSteps: 14, maxMs: 60000 })).find((x) => x.steps);
  assert.deepEqual([r.stop, r.join, r.pick], ['round by its own mark', 6, [8, 9, 10, 11, 12, 13, 6, 7]], JSON.stringify(r));
}
await b.close();
{
process.env.PRESERVE_PLATFORM = 'shopify';
const b = await (await import('./lib.mjs')).launch();
// A row whose own code writes the glide on it and takes it off at the end is read in the middle of a move now and then: two
// readings alike, and the next step the same card at rest. Each such step made the row a step longer than its dots, and
// no dot did anything in the copy (B2B Lifelikes, 2027-01-01).
const strip = `<!doctype html><style>body{margin:0}.splide{width:400px;overflow:hidden}.splide__list{display:flex}.splide__slide{flex:0 0 400px;height:200px}.splide__pagination__page{width:20px;height:20px}</style>
<div class="splide"><div class="splide__track"><div class="splide__list">${[1, 2, 3, 4, 5].map((k) => `<div class="splide__slide"><h3>Card ${k}</h3></div>`).join('')}</div></div><div class="splide__pagination">${[1, 2, 3, 4, 5].map((k) => `<button class="splide__pagination__page" aria-label="Go to slide ${k}"></button>`).join('')}</div></div>
<script id="site">var i=0,l=document.querySelector('.splide__list'),sl=[].slice.call(l.children),d=[].slice.call(document.querySelectorAll('.splide__pagination__page')),t,e;
function mark(){[sl,d].forEach(function(a){a.forEach(function(x,j){x.classList.toggle('is-active',j===i)})})}
function go(k){i=k%5;l.style.transform='translateX(-'+i*400+'px)';l.style.transition='transform 700ms ease';clearTimeout(e);e=setTimeout(function(){l.style.transition='';mark()},700)}
function play(){clearInterval(t);t=setInterval(function(){go(i+1)},2400)}
d.forEach(function(x,k){x.onclick=function(){go(k);play()}});l.style.transform='translateX(0px)';mark();play()</script>`;
const run = async (off, strip_ = strip, press = [3, 1, 4]) => {
  process.env.PRESERVE_OFF = off; const p = await b.newPage({ viewport: { width: 900, height: 600 } }); await p.setContent(strip_); await p.waitForTimeout(300);
  const r = (await recordGalleries(p, { watchMs: 5000, maxSteps: 14, maxMs: 40000 })).find((x) => x.steps);
  const q = await b.newPage({ viewport: { width: 900, height: 600 } }); await q.setContent((await p.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '') + GALLERY_SCRIPT); await q.waitForTimeout(300);
  const got = []; for (const k of press) { await q.click(`.splide__pagination__page >> nth=${k}`); await q.waitForTimeout(1000); got.push(await q.evaluate(() => Math.round(-document.querySelector('.splide__list').getBoundingClientRect().left / 400))); }
  await p.close(); await q.close(); return [got.join(), r];
};
const [got, r] = await run(''); assert.equal(r.steps, 5, JSON.stringify(r)); assert.ok(r.midGlide, JSON.stringify(r)); assert.equal(got, '3,1,4', 'each dot brings its card: ' + JSON.stringify(r));
const [was, r0] = await run('midGlideStep,pageDots'); assert.ok(r0.steps > 5 && was !== '3,1,4', 'without the rule, as before: ' + was + JSON.stringify(r0));
// One dot for a page of cards, on a row that moves on card by card: two dots for five steps (the same store's desktop row,
// 2027-01-02). A press brings up the first card of the dot's page.
const paged = strip.replace(/(<div class="splide__pagination">)[\s\S]*?(<\/div><\/div>)/, `$1${[1, 2].map((k) => `<li><button class="splide__pagination__page" aria-label="Go to page ${k}"></button></li>`).join('')}$2`)
  .replace('[sl,d].forEach(function(a){a.forEach(function(x,j){x.classList.toggle(\'is-active\',j===i)})})', 'sl.forEach(function(x,j){x.classList.toggle(\'is-active\',j===i)});d.forEach(function(x,j){x.classList.toggle(\'is-active\',j===(i>2?1:0))})').replace('go(k);play()', 'go(k*3);play()');
assert.ok(paged.includes('i>2') && paged.includes('k*3'));
const [[pg, r1], [pg0]] = [await run('', paged, [1, 0, 1]), await run('pageDots', paged, [1, 0, 1])];
assert.ok(r1.pageDots, JSON.stringify(r1)); assert.equal(pg, '3,0,3', 'each dot brings the first card of its page: ' + JSON.stringify(r1)); assert.notEqual(pg0, '3,0,3', 'without the rule they do nothing');
process.env.PRESERVE_OFF = '';
await b.close();
}
console.log('gallery pickers, one per slide of the round: ok');
