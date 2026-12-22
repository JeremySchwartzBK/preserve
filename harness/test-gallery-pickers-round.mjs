// One picker per slide of the round, where a slideshow's slides never look again as they did before they were first
// shown: three slides recorded as six states (the round joins at the fourth), three dots. They matched neither count
// and did nothing in the copy (SoccerMaxx's hero, fourteen slides and fourteen dots; Shopify working set, 2026-12-22).
// Usage: node test-gallery-pickers-round.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const N = 3;
const SITE = `<script id="site">
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide')), dots = [].slice.call(document.querySelectorAll('.slideDot'));
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { if (j === i) e.setAttribute('data-seen', ''); e.className = 'slide' + (j === i ? ' sqs-active-slide' : '') + (e.hasAttribute('data-seen') ? ' seen' : ''); e.style.opacity = j === i ? '1' : '0'; }); }
document.querySelector('[data-next]').onclick = function () { show(i + 1); };
document.querySelector('[data-previous]').onclick = function () { show(i - 1); };
dots.forEach(function (d, k) { d.onclick = function () { show(k); }; });
setInterval(function () { dots.forEach(function (d, k) { d.classList.toggle('active-slide', k === i); }); }, 50);
</script>`;
const html = `<!doctype html><body style="margin:0"><div id="block-hero" class="sqs-block" style="position:relative;width:900px">
<div class="sqs-gallery-container" style="position:relative;width:900px;height:400px">
${Array.from({ length: N }, (_, j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="position:absolute;inset:0;opacity:${j ? 0 : 1};background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">Slide ${j + 1}</div>`).join('')}
<button data-previous style="position:absolute;left:0;bottom:0">Prev</button><button data-next style="position:absolute;right:0;bottom:0">Next</button>
</div>
<div class="customSlideButtons">${Array.from({ length: N }, (_, j) => `<button class="slideDot${j ? '' : ' active-slide'}" data-slideindex="${j}" aria-label="Slide ${j + 1}" style="width:20px;height:20px">·</button>`).join('')}</div>
</div><style>.slideDot.active-slide{background:gold}</style>${SITE}</body>`;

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
console.log('gallery pickers, one per slide of the round: ok');
await b.close();
