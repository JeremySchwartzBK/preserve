// "prev" is also short for "preview" (controls.mjs FIND): a review app's stars badge and a link named "…preview…"
// are not previous-slide arrows; a real previous arrow still is. Landmark Project and Lindsay Letters were held for
// "pressing prev does nothing here" on those (2026-12-21).
// Usage: node test-controls-not-arrows.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { FIND, compareControls } from './controls.mjs';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.setContent(`<!doctype html><body><main>
    <span class="jdgm-prev-badge__stars" role="button" aria-label="See all reviews" style="display:inline-block;width:90px;height:18px">*****</span>
    <button class="link frame-preview-link" style="width:140px;height:30px">View Frame Styles</button>
    <button class="carousel__prev" aria-label="Previous" style="width:40px;height:40px">&lt;</button>
    <button class="carousel__next" aria-label="Next" style="width:40px;height:40px">&gt;</button></main></body>`);
  await p.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  const found = await p.evaluate(FIND, 0);
  const kinds = (Array.isArray(found) ? found : found.list || found.out || []).map((c) => c.kind + ':' + c.label);
  assert.equal(kinds.filter((k) => /^prev:/.test(k)).length, 1, JSON.stringify(kinds));
  assert.equal(kinds.filter((k) => /^next:/.test(k)).length, 1, JSON.stringify(kinds));
  assert.equal(kinds.length, 2, 'the badge and the preview link are not controls: ' + JSON.stringify(kinds));
  // A map's own buttons are part of the map, not controls of the page (Portsmouth Golf Centre, 2026-12-23).
  const q = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const map = `<!doctype html><body><main><div class="gm-style" style="width:600px;height:400px;position:relative"><button class="gm-control-active gm-fullscreen-control" aria-label="Toggle fullscreen view" title="Toggle fullscreen view" style="width:40px;height:40px"></button>
    <button aria-label="Zoom in" class="gm-control-active" style="width:40px;height:40px"></button></div>
    <button class="video__play" aria-label="Play video" style="width:60px;height:60px"></button></main></body>`;
  await q.setContent(map); await q.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  const m1 = (await q.evaluate(FIND, 0)).map((c) => c.kind + ':' + c.label);
  assert.equal(m1.length, 1, 'only the film\'s play button is a control, the map\'s buttons are not: ' + JSON.stringify(m1));
  await q.setContent(map); await q.evaluate('window.BUYX = /add to (cart|bag)|buy now/i; window.__pvMapCtl = 1');
  const m0 = (await q.evaluate(FIND, 0)).map((c) => c.kind + ':' + c.label);
  assert.equal(m0.length, 3, 'with the rule off the map\'s buttons are taken for controls again: ' + JSON.stringify(m0));
  // Flickity's arrows share the class "flickity-prev-next-button": the next one is a next arrow, by its label, and
  // a previous one by its own (Bridgewater, custom-built sites, round 7, 2026-12-24). PRESERVE_OFF=arrowBothSidesCheck.
  const fl = `<!doctype html><body><main><button class="flickity-button flickity-prev-next-button previous" aria-label="Previous" style="width:40px;height:40px">&lt;</button>
    <button class="flickity-button flickity-prev-next-button next" aria-label="Next" style="width:40px;height:40px">&gt;</button></main></body>`;
  const r = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await r.setContent(fl); await r.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  assert.deepEqual((await r.evaluate(FIND, 0)).map((c) => c.kind + ':' + c.label).sort(), ['next:>', 'prev:<'], 'each Flickity arrow is read by its own side');
  await r.setContent(fl); await r.evaluate('window.BUYX = /add to (cart|bag)|buy now/i; window.__pvNoArrowBoth = 1');
  assert.deepEqual((await r.evaluate(FIND, 0)).map((c) => c.kind).sort(), ['prev', 'prev'], 'with the rule off both read as previous again');
  // A link to another page drawn with an arrow mark ("All articles", class icon-top-right-arrow) is no slide arrow; a
  // link that says "Next" still is (Anduril, custom-built sites, round 9, 2026-12-25). PRESERVE_OFF=arrowLinkWords.
  const al = `<!doctype html><body><main><a class="LinkButton icon-top-right-arrow link" href="/news" style="display:inline-block;width:120px;height:24px">All articles</a>
    <a class="slider-arrow next" href="/page/2" style="display:inline-block;width:60px;height:24px">Next</a></main></body>`;
  const t = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await t.setContent(al); await t.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  assert.deepEqual((await t.evaluate(FIND, 0)).map((c) => c.label), ['Next'], 'the page link is not an arrow, the "Next" link is');
  await t.setContent(al); await t.evaluate('window.BUYX = /add to (cart|bag)|buy now/i; window.__pvArrowLinkOk = 1');
  assert.equal((await t.evaluate(FIND, 0)).length, 2, 'with the rule off the page link is an arrow again');
  // An accessibility tool's own switch is not a control of the page: the tool is left out of copies (Sweetgreen,
  // "Enable Accessibility", held-back custom sites, 2026-12-25); a page's own "Show more" still is. PRESERVE_OFF=a11yToolControls.
  const ax = `<!doctype html><body><main><button class="ae-link" style="width:160px;height:24px">Enable Accessibility</button>
    <button class="more" style="width:120px;height:30px">Show more</button></main></body>`;
  const u = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await u.setContent(ax); await u.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  assert.deepEqual((await u.evaluate(FIND, 0)).map((c) => c.label), ['Show more'], 'the accessibility switch is not a control, "Show more" is');
  await u.setContent(ax); await u.evaluate('window.BUYX = /add to (cart|bag)|buy now/i; window.__pvA11yCtl = 1');
  assert.equal((await u.evaluate(FIND, 0)).length, 2, 'with the rule off the accessibility switch is a control again');
  // A dot drawn alone under a label is an ornament; a row of dots, or one a visitor can press, is a control
  // (Ravetree, 2026-12-26).
  const dots = `<!doctype html><body><main><div class="tag" style="width:300px;height:120px"><div class="label-underline" style="position:relative;height:6px"><div class="divider-element dot" style="width:6px;height:6px;border-radius:3px;background:#000"></div></div></div>
    <div class="slider" style="width:400px;height:200px"><div class="nav"><div class="slide-dot" style="width:10px;height:10px;display:inline-block"></div><div class="slide-dot" style="width:10px;height:10px;display:inline-block"></div></div></div>
    <div class="hero" style="width:400px;height:200px"><div class="one dot" style="width:12px;height:12px;cursor:pointer"></div></div></main></body>`;
  const v = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await v.setContent(dots); await v.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  assert.equal((await v.evaluate(FIND, 0)).filter((c) => c.kind === 'dot').length, 3, 'the row of two dots and the dot with a pointer are controls, the ornament is not');
  await v.setContent(dots); await v.evaluate('window.BUYX = /add to (cart|bag)|buy now/i; window.__pvLoneDot = 1');
  assert.equal((await v.evaluate(FIND, 0)).filter((c) => c.kind === 'dot').length, 4, 'with the rule off the ornament is pressed as a dot again');
  // Dots on a card that opens when pressed belong to the card; a slideshow's plain dots under the same hand do not
  // (a ticket shop, 2026-12-30). PRESERVE_OFF=dotOnCard.
  const D = '<span class="lv-dot" style="display:inline-block;width:10px;height:10px"></span>';
  const card = `<!doctype html><body><main><div class="ev-card" style="width:300px;height:300px;cursor:pointer"><span class="badge"><span class="badge-dot" style="display:inline-block;width:8px;height:8px"></span> 3 left</span><p>Saturday morning workshop for beginners</p>${D}${D}${D}</div>
    <div class="hero-slider" style="width:400px;height:200px;cursor:pointer"><p>Words on the slide that is on show now</p><div>${D}${D}</div></div></main></body>`;
  const cd = await b.newPage({ viewport: { width: 1200, height: 800 } }), dotsIn = async (off) => { await cd.setContent(card); await cd.evaluate(`window.BUYX = /add to (cart|bag)|buy now/i; window.__pvDotOnCard = ${off}`); return (await cd.evaluate(FIND, 0)).filter((c) => c.kind === 'dot').length; };
  assert.equal(await dotsIn(0), 2, 'the slideshow keeps its two dots, the card has none');
  assert.equal(await dotsIn(1), 6, 'with the rule off the four on the card are pressed as well');
  // The slides beside the one that shows are named "swiper-slide-prev" and "swiper-slide-next": pictures, not arrows
  // (Sharge's press logos, 2026-12-27). The row's own arrow still is one. PRESERVE_OFF=slidesNotArrows.
  const sl = `<!doctype html><body><main><div class="swiper-slide item swiper-slide-prev" style="width:170px;height:54px">A</div>
    <div class="swiper-slide item swiper-slide-duplicate-next" style="width:170px;height:104px">B</div><div class="swiper-button-next" style="width:40px;height:40px"></div></main></body>`;
  const y = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await y.setContent(sl); await y.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  assert.deepEqual((await y.evaluate(FIND, 0)).map((c) => c.kind), ['next'], 'only the arrow is an arrow, not the slides beside the current one');
  await y.setContent(sl); await y.evaluate('window.BUYX = /add to (cart|bag)|buy now/i; window.__pvSlideNames = 1');
  assert.equal((await y.evaluate(FIND, 0)).length, 3, 'with the rule off the two slides are taken for arrows again');
  // A row that goes to and fro by itself shows one arrow at a time: the other rests, faded away, and is not missing
  // (Little Big Bikes' press quotes, 2026-12-27). One that is not in the copy at all is. PRESERVE_OFF=arrowResting.
  const tf = `<!doctype html><body><main><button class="row__btn row__btn--prev" style="width:56px;height:56px;opacity:0" disabled></button><button class="row__btn row__btn--next carousel__arrow" style="width:56px;height:56px"></button></main></body>`.replace('row__btn--prev', 'row__btn--prev carousel__arrow');
  const z = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await z.setContent(tf); await z.evaluate('window.BUYX = /add to (cart|bag)|buy now/i; window.__pvRestToo = 1');
  assert.deepEqual((await z.evaluate(FIND, 0)).map((c) => c.kind), ['next'], 'the faded arrow is still no control to press');
  assert.deepEqual((await z.evaluate(() => window.__pvResting)).map((x) => x[1]), ['prev'], 'it is noted as resting');
  const was = process.env.PRESERVE_PLATFORM; process.env.PRESERVE_PLATFORM = 'shopify';
  const missing = (resting) => compareControls({ controls: {}, counts: { 'page|s1|prev': 1 }, buy: [] }, { controls: {}, counts: { 'page|s1|next': 1 }, buy: [], ...(resting ? { resting } : {}) }, 'desktop')['control-missing'].length;
  assert.equal(missing({ 'page|s1|prev': 1 }), 0, 'an arrow at rest beside its other one is not missing');
  assert.equal(missing(null), 1, 'an arrow the copy does not have is');
  if (was === undefined) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = was;
  console.log('ok');
} finally { await b.close(); }
