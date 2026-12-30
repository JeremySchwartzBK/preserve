// A row whose slides are placed by hand inside one moving part (Flickity) goes along with the pointer while it is
// dragged and glides on to a slide once let go, round its end too: the copy's only jumped when let go (Dos Foxes'
// coffees; Shopify held-back stores, 2026-12-30). PRESERVE_OFF=rowFollows leaves it as it was.
// Usage: node test-gallery-row-follows.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

// Five slides, three in view, a third of the box each; the row's shift and each slide's place are written as Flickity does.
const SITE = `<script id="site">(function () {
var v = document.querySelector('.flickity-viewport'), s = document.querySelector('.flickity-slider'), c = [].slice.call(s.children), i = 0, x = 0, W, d = null, raf;
function draw() { W = v.clientWidth; var L = 5 * W / 3, X = ((-x % L) + L) % L; s.style.transform = 'translateX(' + (-X / W * 100).toFixed(2) + '%)';
  c.forEach(function (e, j) { var l = j * W / 3; if (l + W / 3 <= X + 1) l += L; e.style.left = (l / W * 100).toFixed(2) + '%'; e.classList.toggle('is-selected', j === ((i % 5) + 5) % 5); }); }
function to(k) { i = k; cancelAnimationFrame(raf); var a = x, b = -k * v.clientWidth / 3, t = performance.now(); (function f() { var p = Math.min(1, (performance.now() - t) / 200); x = a + (b - a) * p; draw(); if (p < 1) raf = requestAnimationFrame(f); })(); }
draw(); addEventListener('resize', function () { x = -i * v.clientWidth / 3; draw(); });
document.querySelector('.f-next').addEventListener('click', function () { to(i + 1); }); document.querySelector('.f-prev').addEventListener('click', function () { to(i - 1); });
v.addEventListener('pointerdown', function (e) { cancelAnimationFrame(raf); d = [e.clientX, x]; });
addEventListener('pointermove', function (e) { if (d) { x = d[1] + e.clientX - d[0]; draw(); } });
addEventListener('pointerup', function () { if (d) { d = null; to(Math.round(-x / (v.clientWidth / 3))); } });
})();
//# sourceURL=https://theme.example/x.js
</script>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0}.flickity-viewport{position:relative;overflow:hidden;height:300px;margin:0 60px;user-select:none}.flickity-slider{position:absolute;width:100%;height:100%}.flickity-slider>article{position:absolute;width:33.33%;height:300px}button{width:50px;height:50px}</style></head><body>
<div class="shopify-section" id="shopify-section-row"><div class="js-carousel flickity-enabled is-draggable"><div class="flickity-viewport"><div class="flickity-slider">${[0, 1, 2, 3, 4].map((j) => `<article style="background:hsl(${j * 70},50%,60%)"><h3>Coffee ${j + 1}</h3></article>`).join('')}</div></div><button class="f-prev flickity-button flickity-prev-next-button previous" aria-label="Previous">p</button><button class="f-next flickity-button flickity-prev-next-button next" aria-label="Next">n</button></div></div>${SITE}</body></html>`;

const b = await launch();
try {
  const record = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await b.newPage({ viewport: { width: 1320, height: 700 } });
    await page.setContent(html); await page.evaluate(() => { window.__pvSwiperNote = () => {}; }); await page.waitForTimeout(300);
    const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 30000 });
    const cfg = await page.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); return g && JSON.parse(g.getAttribute('data-pv-gal')); });
    const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', () => GALLERY_SCRIPT + '</body>');
    await page.close(); delete process.env.PRESERVE_OFF; return { cfg, copy, out };
  };
  const on = await record('');
  assert.ok(on.cfg?.steps.length === 5 && on.cfg.fol, 'five steps, and the row is noted as going along: ' + JSON.stringify([on.out, on.cfg?.fol]).slice(0, 500));
  assert.ok(on.cfg.fol.land > 600, 'a long drag lands two slides on: ' + JSON.stringify(on.cfg.fol));
  assert.equal((await record('rowFollows')).cfg.fol, undefined, 'rule off: not noted');

  for (const w of [1320, 1620]) {
    const p = await b.newPage({ viewport: { width: w, height: 700 } }); await p.setContent(on.copy); await p.waitForTimeout(300);
    const third = (w - 120) / 3;
    // The slides in view, each with its left edge counted from the box's.
    const see = () => p.evaluate(() => { const v = document.querySelector('.flickity-viewport').getBoundingClientRect(); return [...document.querySelectorAll('.flickity-slider>article')].map((e, j) => [j + 1, Math.round(e.getBoundingClientRect().left - v.left), e.offsetWidth]).filter(([, x, q]) => x + q > 3 && x < v.width - 3).sort((a, c) => a[1] - c[1]).map(([j, x]) => [j, x]); });
    const near = (got, want, what) => assert.ok(got.length === want.length && got.every(([j, x], k) => j === want[k][0] && Math.abs(x - want[k][1]) <= 3), `${w} px, ${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want.map(([j, x]) => [j, Math.round(x)]))}`);
    const drag = async (from, dx) => { await p.mouse.move(from, 150); await p.mouse.down(); for (let k = 1; k <= 6; k++) { await p.mouse.move(from + dx * k / 6, 150); await p.waitForTimeout(16); } };
    near(await see(), [[1, 0], [2, third], [3, 2 * third]], 'as opened');
    await drag(w / 2 + 100, -200);
    near(await see(), [[1, -200], [2, third - 200], [3, 2 * third - 200], [4, 3 * third - 200]], 'a third of the way to the left it has gone along');
    await p.mouse.up(); await p.waitForTimeout(700);
    near(await see(), [[2, 0], [3, third], [4, 2 * third]], 'let go, it rests on the next slide');
    assert.equal(await p.evaluate(() => document.querySelector('.is-selected h3').textContent), 'Coffee 2', 'which is the current one');
    // Two slides back, over the start of the round: the last slide comes in from the left.
    await drag(300, 2 * third);
    near(await see(), [[5, 0], [1, third], [2, 2 * third]], 'dragged to the right the last slide has come in');
    await p.mouse.up(); await p.waitForTimeout(700);
    near(await see(), [[5, 0], [1, third], [2, 2 * third]], 'and it stays there');
    await p.mouse.click(w / 2, 150); await p.click('.f-next'); await p.waitForTimeout(700);
    near(await see(), [[1, 0], [2, third], [3, 2 * third]], 'the arrow goes on from there');
    await drag(w / 2, -30); await p.mouse.up(); await p.waitForTimeout(700);
    near(await see(), [[1, 0], [2, third], [3, 2 * third]], 'a small pull springs back');
    // A quick drag over a slide and a quarter carries on to the second one, as such rows do live; let go at rest it goes back to one.
    for (const [still, want] of [[0, 'Coffee 3'], [250, 'Coffee 2']]) {
      const x = w / 2 + 300; await p.mouse.move(x, 150); await p.mouse.down(); for (let k = 1; k <= 8; k++) { await p.mouse.move(x - 1.25 * third * k / 8, 150); await p.waitForTimeout(8); } await p.waitForTimeout(still); await p.mouse.up(); await p.waitForTimeout(700);
      assert.equal(await p.evaluate(() => document.querySelector('.is-selected h3').textContent), want, `${w} px, let go after ${still} ms`);
      for (let k = want === 'Coffee 3' ? 2 : 1; k; k--) { await p.mouse.click(w / 2, 150); await p.click('.f-prev'); await p.waitForTimeout(700); }
    }
    await p.close();
  }
  console.log('ok test-gallery-row-follows');
} finally { await b.close(); }
