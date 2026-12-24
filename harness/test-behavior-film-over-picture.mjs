// A hero film that lets presses through (pointer-events none) and is drawn over its stand-in picture. The list of
// what lies at a point leaves such a film out, so the picture UNDER it read as over it and the copy was held for
// "a video plays behind a still picture" (Premiata's hero, Shopify working set, 2026-12-23). The film takes the
// pointer while the list is read. A picture that really is over a film still hides it.
// Usage: node test-behavior-film-over-picture.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { videoState } from './behavior.mjs';
const html = `<!doctype html><style>body{margin:0}.hero{position:relative;width:800px;height:400px}.hero img{position:absolute;inset:0;width:100%;height:100%}
.film{position:absolute;inset:0;pointer-events:none}.film video{width:100%;height:100%}.b .film{pointer-events:auto}.b img{z-index:2}</style>
<div class="hero a"><img class="still" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="><div class="film"><video data-pv-vid="0" data-pv-t0="0" muted></video></div></div>
<div class="hero b"><div class="film"><video data-pv-vid="1" data-pv-t0="0" muted></video></div><img class="still" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="></div>
<script>window.__preserveAnchor=function(e){return {blockId:e.closest('.hero').className}}</script>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 900 } });
  await p.setContent(html);
  assert.equal((await p.evaluate(videoState, [0, true])).hiddenBy, null, 'a film drawn over its picture is not hidden by it, though presses pass through the film');
  assert.equal(await p.evaluate(() => document.querySelector('video').getAttribute('style') || ''), '', 'and the film is left as it was');
  assert.equal((await p.evaluate(videoState, [0, false])).hiddenBy, 'still', 'the rule off: the picture under it read as over it');
  assert.equal((await p.evaluate(videoState, [1, true])).hiddenBy, 'still', 'a picture that is over a film still hides it');
  console.log('behavior film over picture: ok');
} finally { await b.close(); }
