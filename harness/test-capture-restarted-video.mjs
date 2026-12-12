// A silent film with no "loop" of its own that the site's code starts again when it ends goes round in the copy too
// (capture.mjs markRestartedVideos); one that plays once and stops is left to stop, where it was. The Landmark
// Project's two background films played once in the copy and stood still (2026-12-12).
// Usage: node test-capture-restarted-video.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { markRestartedVideos } from './capture.mjs';

const file = new URL('./fixtures/three-seconds.webm', import.meta.url);
const PAGE = `<!doctype html><body>
<video id="again" muted playsinline style="display:block;width:160px;height:90px" src="/v.webm"></video>
<video id="once" muted playsinline style="display:block;width:160px;height:90px" src="/v.webm"></video>
<div style="height:3000px"></div>
<video id="far" muted playsinline style="display:block;width:160px;height:90px" src="/v.webm"></video>
<video id="looped" muted loop playsinline style="display:block;width:160px;height:90px" src="/v.webm"></video>
<script>document.querySelectorAll('video').forEach(function(v){v.play()});
['again','far'].forEach(function(id){var v=document.getElementById(id);v.addEventListener('ended',function(){v.currentTime=0;v.play()})});</script></body>`;
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.route('https://site.test/**', (r) => (r.request().url().endsWith('.webm') ? r.fulfill({ contentType: 'video/webm', body: fs.readFileSync(file) }) : r.fulfill({ contentType: 'text/html', body: PAGE })));
  await page.goto('https://site.test/'); await sleep(1500);
  assert.equal(await markRestartedVideos(page), 2, 'the two films the site starts again are found');
  assert.equal(await page.evaluate(() => scrollY), 0, 'the page is left where it was');
  const a = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('video')].map((v) => [v.id, [v.hasAttribute('loop'), v.hasAttribute('data-pv-again'), v.ended]])));
  assert.deepEqual(a.again, [true, true, false], 'a film the site starts again gets loop');
  assert.deepEqual(a.far, [true, true, false], 'so does one further down the page');
  assert.deepEqual(a.once.slice(0, 2), [false, false], 'a film that plays once is left without loop');
  assert.deepEqual(a.looped, [true, false, false], 'one with its own loop is left alone');
  console.log('capture restarted video: ok');
} finally { await browser.close(); }
