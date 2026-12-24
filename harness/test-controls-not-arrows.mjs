// "prev" is also short for "preview" (controls.mjs FIND): a review app's stars badge and a link named "…preview…"
// are not previous-slide arrows; a real previous arrow still is. Landmark Project and Lindsay Letters were held for
// "pressing prev does nothing here" on those (2026-12-21).
// Usage: node test-controls-not-arrows.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { FIND } from './controls.mjs';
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
  console.log('ok');
} finally { await b.close(); }
