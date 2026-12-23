// A film that plays only under the pointer: a row of product films, each standing still until the pointer is on it
// and stopping when it leaves, each with an "autoplay" of its own that the site's code holds back. The copy played
// all of them at once from the start (Mini Mad Things' shoppable videos, Shopify working set 2026-12-23). Capture
// tries one of each kind with the pointer, marks the kind, and the copy's script plays each under the pointer only.
// A film that plays by itself, one that only a press starts, and one that plays on once started are left alone.
// Usage: node test-capture-hover-videos.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { hoverVideos, settleHoverVideos, markPlayedVideos } from './capture.mjs';
import { VHOV_SCRIPT } from './build.mjs';
// No film file here: play and pause are counted, and "paused" reads the count.
const stub = '<script>window.__on={};HTMLMediaElement.prototype.play=function(){this.__on=1;window.__on[this.id]=1;return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){this.__on=0;window.__on[this.id]=0};Object.defineProperty(HTMLMediaElement.prototype,"paused",{get:function(){return !this.__on}})</scr' + 'ipt>';
const html = `<!doctype html><body>${stub}<style>body{margin:0}.gap{height:900px}.row{display:flex;gap:20px}.card{position:relative;width:200px;height:300px}video{display:block;width:200px;height:300px;background:#ccc}.card a{position:absolute;inset:0}</style>
<video id="hero" class="hero" muted autoplay loop></video>
<div class="gap"></div>
<div class="row">${[0, 1, 2].map((i) => `<div class="card"><video id="c${i}" class="film" muted autoplay loop preload="none"></video><a href="#p${i}"></a></div>`).join('')}</div>
<div class="solo"><video id="press" class="press" muted preload="none"></video></div>
<div class="once"><video id="stays" class="stays" muted preload="none"></video></div>
<div class="heldbox"><video id="held" class="held" muted autoplay preload="none"></video><video id="slow" class="slow" muted autoplay preload="none"></video></div>
<div class="gap"></div>
<script>
document.getElementById('hero').play();
for (const c of document.querySelectorAll('.card')) { const v = c.querySelector('video'); c.addEventListener('mouseenter', () => v.play()); c.addEventListener('mouseleave', () => v.pause()); }
document.querySelector('.once').addEventListener('mouseenter', () => document.getElementById('stays').play());
</scr${''}ipt></body>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.setContent(html); await sleep(200);
  const n = await hoverVideos(p);
  // "held" is fully loaded and was stopped by the page before it began; "slow" has not loaded yet (there is no file).
  await p.evaluate(() => Object.defineProperty(document.getElementById('held'), 'readyState', { get: () => 4 }));
  await p.evaluate(markPlayedVideos); await p.evaluate(settleHoverVideos);
  const tags = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('video')].map((v) => [v.id, [v.getAttribute('data-pv-vhov'), v.hasAttribute('autoplay')]])));
  assert.equal(n, 3, 'the three films of the row are marked: ' + JSON.stringify(tags));
  for (const id of ['c0', 'c1', 'c2']) assert.deepEqual(tags[id], ['1', false], 'a film that plays under the pointer has no start of its own in the copy: ' + id);
  assert.deepEqual(tags.hero, [null, true], 'a film that plays by itself is left alone');
  assert.equal(tags.press[0], null, 'so is one the pointer does not start');
  assert.equal(tags.stays[0], null, 'and one that plays on when the pointer has gone');
  const held = await p.evaluate(() => ['held', 'slow'].map((id) => { const v = document.getElementById(id); return [v.hasAttribute('autoplay'), v.hasAttribute('data-pv-vheld')]; }));
  assert.deepEqual(held[0], [false, true], 'a loaded film the page stopped before it began does not start by itself in the copy');
  assert.deepEqual(held[1], [true, false], 'one that has not loaded yet keeps its own start');
  assert.equal(await p.evaluate(() => scrollY), 0, 'the page is left scrolled where it was');
  assert.equal(await p.evaluate(() => document.querySelectorAll('[data-pv-vhov-try]').length), 0, 'no working marks are left');
  // The copy: the site's code is gone, ours plays each under the pointer.
  const c = await b.newPage({ viewport: { width: 1000, height: 700 } });
  const saved = (await p.content()).replace(/<script>\s*document\.getElementById\('hero'\)[\s\S]*?<\/script>/, '').replace('</body>', VHOV_SCRIPT + '</body>');
  assert.ok(!/addEventListener\('mouseenter'/.test(saved), 'the test took the page\'s own code out');
  await c.setContent(saved); await sleep(300);
  const on = () => c.evaluate(() => Object.entries(window.__on).filter(([, v]) => v).map(([k]) => k).sort().join(','));
  assert.equal(await on(), '', 'at rest none of the row plays');
  await c.evaluate(() => scrollTo(0, 800)); await sleep(200);
  const box = await c.evaluate(() => { const r = document.getElementById('c1').getBoundingClientRect(); return { x: r.left + 100, y: r.top + 150 }; });
  await c.mouse.move(box.x, box.y, { steps: 3 }); await sleep(300);
  assert.equal(await on(), 'c1', 'the film under the pointer plays');
  await c.mouse.move(box.x + 220, box.y, { steps: 3 }); await sleep(300);
  assert.equal(await on(), 'c2', 'the next one plays when the pointer moves to it, and the first stops');
  await c.mouse.move(900, 20, { steps: 3 }); await sleep(300);
  assert.equal(await on(), '', 'and none plays once the pointer has left');
  console.log('ok');
} finally { await b.close(); }
