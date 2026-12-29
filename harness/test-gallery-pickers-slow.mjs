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
await b.close();
console.log('gallery pickers slow: ok');
