// A row of slide pickers beside a slideshow (dots, one button per slide) jumps to its slide in the copy, and the one for
// the slide on screen is marked as it was live. Marine Federal's hero dots, built by the site's own code over
// Squarespace's hidden thumbnails, did nothing in the copy, whose own player only knew the arrows and the timer
// (Jeremy, 2026-12-04). The capture presses each picker once and notes the slide it brings up (cfg.pick); the copy's
// player wires them up from that. The site's own script is not in the copy, as in a real one.
// Usage: node test-gallery-pickers.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { recordGalleries, FILM_BAR_INIT, filmBarsRest } from './capture.mjs';
import { GALLERY_SCRIPT, galleryScript, FILM_BAR_SCRIPT } from './build.mjs';

const N = 3;
const SITE = `<script id="site">
var i = 0, sl = [].slice.call(document.querySelectorAll('.slide')), dots = [].slice.call(document.querySelectorAll('.slideDot'));
function show(k) { i = (k + ${N}) % ${N}; sl.forEach(function (e, j) { e.className = 'slide' + (j === i ? ' sqs-active-slide' : ''); e.style.opacity = j === i ? '1' : '0'; }); }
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
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 20000 });
const g = out.find((r) => r.pick);
assert.ok(g, 'pickers recorded: ' + JSON.stringify(out));
assert.deepEqual(g.pick, [0, 1, 2], 'each picker brings up its own slide');
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-gal-pick]').length), N);
// Saved on the first slide, with the site's code there too.
assert.equal(await page.evaluate(() => document.querySelector('.slide').classList.contains('sqs-active-slide')), true);

// The copy: the page as recorded, without the site's script, with our player.
const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
const c = await b.newPage({ viewport: { width: 1100, height: 700 } });
await c.setContent(copy); await c.waitForTimeout(300);
const state = () => c.evaluate(() => ({ on: [...document.querySelectorAll('.slide')].findIndex((e) => e.classList.contains('sqs-active-slide')),
  dots: [...document.querySelectorAll('.slideDot')].map((d) => d.classList.contains('active-slide')) }));
assert.deepEqual(await state(), { on: 0, dots: [true, false, false] });
await c.click('.slideDot >> nth=2'); await c.waitForTimeout(300);
assert.deepEqual(await state(), { on: 2, dots: [false, false, true] }, 'third dot goes to the third slide and is marked');
await c.click('.slideDot >> nth=1'); await c.waitForTimeout(300);
assert.deepEqual(await state(), { on: 1, dots: [false, true, false] }, 'going back works too');
await c.click('[data-pv-gal-next]'); await c.waitForTimeout(300);
assert.deepEqual(await state(), { on: 2, dots: [false, false, true] }, 'the arrows move the mark along');
// The slideshow's own frame says "start" and "end" (Blaze Slider; DLG's phone dots, Shopify 2026-12-29): it changes with
// the slides and holds the dots, and they are pickers all the same.
const dotsRow = html.slice(html.indexOf('<div class="customSlideButtons">'), html.indexOf('</div>', html.indexOf('<div class="customSlideButtons">')) + 6);
const framed = html.replace(dotsRow, '').replace('height:400px">', 'height:400px"><div class="frame start" style="position:absolute;inset:0">').replace('>Next</button>', `>Next</button><div style="position:absolute;bottom:40px">${dotsRow}</div></div>`)
  .replace("function show(k) {", "function show(k) { var f = document.querySelector('.frame'), q = (k + 3) % 3; f.classList.toggle('start', q === 0); f.classList.toggle('end', q === 2);");
process.env.PRESERVE_PLATFORM = 'shopify';
for (const off of ['', 'pickersInFrame,plainPickers']) {
  if (off) process.env.PRESERVE_OFF = off;
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } }); await p.setContent(framed); await p.waitForTimeout(300);
  const r = await recordGalleries(p, { watchMs: 1500, maxSteps: 8, maxMs: 20000 }); delete process.env.PRESERVE_OFF; await p.close();
  assert.deepEqual(r.find((x) => x.pick)?.pick, off ? undefined : [0, 1, 2], off + JSON.stringify(r));
}
// Our stylesheet's shared names stay with their dot where the site has a mark of its own: the current dot is the long one
// all the way round (Sharge, Shopify 2026-12-30).
{
  const DOTS = [0, 1, 2].map((k) => `<button class="dot ${k === 1 ? 'z82' : 'z85'} u${k}" data-pv-gal-pick="7:${k}" data-pv-gi="${k}" aria-current="${!k}"></button>`).join('');
  const css = '.dot{height:8px;padding:0;border:0}.z85{width:32px}.z82{width:80px}.u1[aria-current="false"]{width:32px}.u0[aria-current="true"],.u2[aria-current="true"]{width:80px}';
  const cfg = JSON.stringify({ id: 7, pick: [0, 1, 2], steps: [0, 1, 2].map((i) => [0, 1, 2].map((k) => [`dot`, '', `aria-current=${i === k}`])) }).replace(/"/g, '&quot;');
  for (const off of ['', 'sharedNamesStay']) {
    if (off) process.env.PRESERVE_OFF = off;
    const p = await b.newPage({ viewport: { width: 1100, height: 700 } }), wrong = []; p.on('pageerror', (e) => wrong.push(e.message));
    await p.setContent(`<style>${css}</style><div data-pv-gal="${cfg}" style="height:300px">${DOTS}</div>${galleryScript()}`); await p.waitForTimeout(300);
    const seen = []; for (const k of [1, 2, 0]) { await p.click(`.dot >> nth=${k}`); await p.waitForTimeout(250); seen.push(await p.evaluate(() => [...document.querySelectorAll('.dot')].map((e) => (e.getAttribute('aria-current') === 'true' ? '*' : '') + e.offsetWidth).join(' '))); }
    delete process.env.PRESERVE_OFF; await p.close(); assert.deepEqual(wrong, []);
    const right = ['32 *80 32', '32 32 *80', '*80 32 32'];
    if (off) assert.notDeepEqual(seen, right, 'with the rule off the lengths swap'); else assert.deepEqual(seen, right, 'the current dot is the long one');
  }
}
// Nor does the first dot's own missing margin go round with the mark (Aruwant's hero, Shopify 2027-01-02).
{
  const css = '.row{display:flex}.dot{height:8px;width:20px;padding:0;border:0;background:#ccc}.z2v{margin:0}.z30{margin:0 0 0 15px}.dot[aria-current="true"]{background:#111}';
  const DOTS = [0, 1, 2].map((k) => `<button class="dot ${k ? 'z30' : 'on z2v'} u${k}" data-pv-gal-pick="7:${k}" data-pv-gi="${k}" aria-current="${!k}"></button>`).join('');
  const cfg = JSON.stringify({ id: 7, pick: [0, 1, 2], steps: [0, 1, 2].map((i) => [0, 1, 2].map((k) => ['dot', '', `aria-current=${i === k}`])) }).replace(/"/g, '&quot;');
  for (const off of ['', 'sharedNamesStay']) {
    if (off) process.env.PRESERVE_OFF = off;
    const p = await b.newPage({ viewport: { width: 1100, height: 700 } });
    await p.setContent(`<style>${css}</style><div data-pv-gal="${cfg}" style="height:300px"><div class="row">${DOTS}</div></div>${galleryScript()}`); await p.waitForTimeout(300);
    const seen = []; for (const k of [1, 2, 0]) { await p.click(`.dot >> nth=${k}`); await p.waitForTimeout(250); seen.push(await p.evaluate(() => [...document.querySelectorAll('.dot')].map((e) => (e.getAttribute('aria-current') === 'true' ? '*' : '') + e.offsetLeft).join(' '))); }
    delete process.env.PRESERVE_OFF; await p.close();
    const right = ['8 *43 78', '8 43 *78', '*8 43 78'];
    if (off) assert.notDeepEqual(seen, right, 'with the rule off the dots shift'); else assert.deepEqual(seen, right, 'every dot stays in its place');
  }
}
// A film that gets its player bar from the pointer is saved without it, and gets it in the copy the same way; one that
// always had it keeps it.
{
  const film = '<video id="a" style="width:300px;height:200px;display:block"></video><video id="b" controls style="width:300px;height:200px;display:block"></video>';
  const cx = await b.newContext({ viewport: { width: 1100, height: 700 } }); await cx.addInitScript(FILM_BAR_INIT);
  const p = await cx.newPage(); await p.route('http://film.test/', (r) => r.fulfill({ contentType: 'text/html', body: film + "<script>['mouseenter','click'].forEach(t=>a.addEventListener(t,()=>a.setAttribute('controls','controls')))</script>" }));
  await p.goto('http://film.test/'); const bars = (q) => q.evaluate(() => [...document.querySelectorAll('video')].map((v) => v.hasAttribute('controls')));
  await p.mouse.move(100, 100); await p.mouse.move(100, 300); await p.mouse.move(800, 600);
  assert.deepEqual(await bars(p), [true, true], 'the pointer brought the bar'); assert.equal(await p.evaluate(filmBarsRest), 1);
  assert.deepEqual(await bars(p), [false, true]);
  const saved = (await p.content()).replace(/<script>[\s\S]*?<\/script>/, ''), q = await b.newPage({ viewport: { width: 1100, height: 700 } });
  await q.setContent(saved + FILM_BAR_SCRIPT); assert.deepEqual(await bars(q), [false, true], 'the copy opens without it');
  await q.mouse.move(100, 100); assert.deepEqual(await bars(q), [true, true], 'and the pointer brings it'); await cx.close(); await q.close();
}
await b.close();
console.log('gallery pickers: ok');
process.exit(0);
