// An arrow whose shared class names both sides (Flickity's "flickity-prev-next-button previous" and "... next"):
// both the next and previous lists took each arrow, so in Bridgewater's copy the previous arrow stepped forward and
// back at once and did nothing (custom-built sites, round 5, 2026-12-23). Each arrow now goes to the side its label,
// or else its own class word, says. PRESERVE_OFF=arrowBothSides
// Usage: node test-gallery-arrow-both-sides.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const cards = Array.from({ length: 5 }, (_, i) => `<div class="card" style="flex:0 0 400px;height:240px;background:hsl(${i * 60},60%,70%)">Story ${i + 1}</div>`).join('');
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;height:3000px}.carousel{margin:400px 40px 0;width:800px;position:relative}
.flickity-viewport{overflow:hidden}.flickity-slider{display:flex;transition:transform .2s}</style></head><body>
<div class="carousel"><div class="flickity-viewport"><div class="flickity-slider" style="transform:translateX(0px)">${cards}</div></div>
<button class="flickity-button flickity-prev-next-button previous customButton" type="button" aria-label="Previous" onclick="go(-1)">‹</button>
<button class="flickity-button flickity-prev-next-button next customButton" type="button" aria-label="Next" onclick="go(1)">›</button></div>
<script>var i=0;function go(d){i=(i+d+5)%5;document.querySelector('.flickity-slider').style.transform='translateX('+(-400*i)+'px)'}</script></body></html>`;
const b = await launch();
try {
  const rec = async (env) => {
    if (env) process.env.PRESERVE_OFF = env; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html);
    const all = await recordGalleries(p, { watchMs: 1500 });
    const marks = await p.evaluate(() => [...document.querySelectorAll('.flickity-prev-next-button')].map((e) => [e.classList.contains('next') ? 'next' : 'prev', e.hasAttribute('data-pv-gal-next'), e.hasAttribute('data-pv-gal-prev')]));
    await p.close(); return [all, marks];
  };
  const [all, marks] = await rec('');
  assert.ok(all.some((x) => x.steps >= 2), 'the row is recorded: ' + JSON.stringify(all));
  assert.deepEqual(marks, [['prev', false, true], ['next', true, false]], 'each arrow on its own side: ' + JSON.stringify(marks));
  const [, off] = await rec('arrowBothSides');
  assert.ok(off.some(([, n, p]) => n && p), 'without the rule an arrow is on both sides: ' + JSON.stringify(off));
  console.log('gallery arrow both sides: ok');
} finally { await b.close(); }
