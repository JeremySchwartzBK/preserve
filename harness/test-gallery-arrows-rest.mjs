// A gallery's arrow that showed when the gallery was recorded is shown again at the end of capture when something
// has since written "display: none" on it (capture.mjs recordGalleries notes it, putArrowsRest puts it back).
// kintsugihealth.com's testimonials (Webflow slider, 2026-12-25): the slider hides "previous" on its first slide
// and the site's code shows it again, dimmed, after every tap; a redraw with no tap later in capture left the phone
// copy without the arrow. An arrow that was hidden when recorded stays hidden.
// Usage: node test-gallery-arrows-rest.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { recordGalleries, putArrowsRest, noteRest } = await import('./capture.mjs');
const cards = Array.from({ length: 5 }, (_, i) => `<div class="card" style="flex:0 0 400px;height:240px;background:hsl(${i * 60},60%,70%)">Story ${i + 1}</div>`).join('');
const slider = (id, prevStyle) => `<div class="carousel" id="${id}"><div class="flickity-viewport"><div class="flickity-slider" style="transform:translateX(0px)">${cards}</div></div>
<button class="flickity-button flickity-prev-next-button previous" type="button" aria-label="Previous" style="${prevStyle}" onclick="go('${id}',-1)">‹</button>
<button class="flickity-button flickity-prev-next-button next" type="button" aria-label="Next" onclick="go('${id}',1)">›</button></div>`;
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;height:3000px}.carousel{margin:200px 40px 0;width:800px;position:relative}
.flickity-viewport{overflow:hidden}.flickity-slider{display:flex;transition:transform .2s}.flickity-button{display:flex}</style></head><body>
${slider('a', 'display: flex; opacity: 0.5;')}
<script>var at={a:0,b:0};function go(id,d){at[id]=(at[id]+d+5)%5;document.querySelector('#'+id+' .flickity-slider').style.transform='translateX('+(-400*at[id])+'px)'}</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(html);
  const all = await recordGalleries(p, { watchMs: 1500 });
  assert.ok(all.some((x) => x.steps >= 2 && x.how === 'arrow'), 'the row is recorded by its arrows: ' + JSON.stringify(all).slice(0, 300));
  // The slider draws itself again with no tap: "previous" hidden on the first slide.
  await p.evaluate(() => { document.querySelector('#a .previous').style.display = 'none'; });
  const look = () => p.evaluate(() => ['a'].map((id) => { const e = document.querySelector('#' + id + ' .previous'); return [e.getAttribute('style') || '', getComputedStyle(e).display]; }));
  assert.equal((await look())[0][1], 'none');
  assert.equal(await p.evaluate(putArrowsRest), 1, 'one arrow is shown again');
  const [a2] = await look();
  assert.equal(a2[1], 'flex', 'the arrow shows as the stylesheet has it: ' + JSON.stringify(a2));
  assert.ok(/opacity: 0\.5/.test(a2[0]), 'and keeps the dim look the site gave it');
  assert.equal(await p.evaluate(putArrowsRest), 0, 'nothing more to do');
  // An arrow hidden when the gallery was recorded stays hidden.
  const q = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await q.setContent(html.replace('display: flex; opacity: 0.5;', 'display: none;'));
  await recordGalleries(q, { watchMs: 1500 });
  assert.equal(await q.evaluate(putArrowsRest), 0, 'an arrow that was hidden when recorded is left hidden');
  // An arrow that showed when the page arrived and that the slider hid before it was recorded (a redraw with no
  // tap, as after capture's small change of the window's size) gets the display it had on arrival.
  const c = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await c.setContent(html);
  await c.evaluate(noteRest);
  await c.evaluate(() => { document.querySelector('#a .previous').style.display = 'none'; });
  await recordGalleries(c, { watchMs: 1500 });
  assert.equal(await c.evaluate(() => getComputedStyle(document.querySelector('#a .previous')).display), 'none');
  await c.evaluate(() => { window.__pvNoArrow0 = 1; });
  assert.equal(await c.evaluate(putArrowsRest), 0, 'with the rule off it stays hidden');
  await c.evaluate(() => { delete window.__pvNoArrow0; });
  assert.equal(await c.evaluate(putArrowsRest), 1, 'the arrow hidden before the recording is shown again');
  assert.equal(await c.evaluate(() => document.querySelector('#a .previous').style.display), 'flex');
  // Arrows that are plain boxes taking the keyboard, named as the row's "next" and "prev" (Homebred, 2026-12-30).
  const d = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await d.setContent(html.replace(/<button class="flickity-button flickity-prev-next-button previous"[^>]*?onclick="([^"]*)">‹<\/button>/, '<div class="carousel--prev" tabindex="-1" onclick="$1">‹</div>').replace(/<button class="flickity-button flickity-prev-next-button next"[^>]*?onclick="([^"]*)">›<\/button>/, '<div class="carousel--next" tabindex="0" onclick="$1">›</div>'));
  const boxes = await recordGalleries(d, { watchMs: 1500 });
  assert.ok(await d.$('.carousel--next') && boxes.some((x) => x.steps >= 2 && x.how === 'arrow'), 'a row whose arrows are boxes is recorded by them: ' + JSON.stringify(boxes).slice(0, 300));
  assert.ok(await d.$('.carousel--next[data-pv-gal-next]') && await d.$('.carousel--prev[data-pv-gal-prev]'), 'and both are noted for the copy');
  console.log('gallery arrows rest: ok');
} finally { await b.close(); }
process.exit(0);
