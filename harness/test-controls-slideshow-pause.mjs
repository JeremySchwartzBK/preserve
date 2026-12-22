// A slideshow's own pause button stops what moves: nothing can be seen to happen after the press, and the check's
// pictures of the live page caught the slideshow's next step instead ("pressing Pause slideshow changes 61% of the
// window on the live site, not in the copy": Opro Mouthguards, held by this alone, 2026-12-22). It is not judged by
// pictures; a film's play button still is. Its dots, named only by their words ("Load slide 1 of 2"), are dots. Usage: node test-controls-slideshow-pause.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { FIND } from './controls.mjs';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.setContent(`<!doctype html><body><main><div style="width:800px;height:300px;background:#89a">
    <button type="button" class="slideshow-nav__btn autoplay-btn btn" style="width:38px;height:38px"><span class="pause-icon"><span style="position:absolute;clip:rect(0 0 0 0)">Pause slideshow</span></span><span class="play-icon" hidden><span>Play slideshow</span></span></button>
    <button class="page-btn" aria-current="true" style="width:30px;height:30px"><span style="position:absolute;clip:rect(0 0 0 0)">Load slide 1 of 2</span></button><button class="page-btn" style="width:30px;height:30px"><span style="position:absolute;clip:rect(0 0 0 0)">Load slide 2 of 2</span></button>
    <button type="button" class="video__play" aria-label="Play video" style="width:60px;height:60px">▶</button></div></main></body>`);
  await p.evaluate('window.BUYX = /add to (cart|bag)|buy now/i');
  const found = await p.evaluate(FIND, 0);
  const kinds = (Array.isArray(found) ? found : found.list || found.out || []).map((c) => c.kind + ':' + c.label);
  assert.deepEqual(kinds.map((k) => k.split(':')[0]).sort(), ['dot', 'dot', 'play'], 'the pause button is left out; dots named only by their words are dots: ' + JSON.stringify(kinds));
  const list = Array.isArray(found) ? found : found.list || found.out || [];
  assert.deepEqual(list.filter((c) => c.kind === 'dot').map((c) => !!c.on), [true, false], 'and the lit one is known');
  console.log('controls slideshow pause: ok');
} finally { await b.close(); }
