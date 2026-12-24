// A lazy loader's spinner over a picture's frame, there until the picture arrives as it is scrolled to, is not the
// page's design coming in: New York Cares' copy, its pictures simply there, was held for 24 parts "drawn in" that were
// such spinners going away (custom-built sites, round 2, 2026-12-22). Over a small picture still on its way the
// spinner covers most of it, and six were read as "drawn in" again (round 4, 2026-12-23). An underline drawn under a
// heading still counts. A loader that keeps its own "loading" mark on the frame a moment after the picture has
// arrived (Blazy's is-b-loading, its 30 px mark still up: round 5) is still loading.
// Usage: node test-motion-loader-mark.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-loader-'));
const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#7a9"/></svg>');
const page = (live) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}
.media{position:relative;width:400px;height:300px;background:#eee}.face{position:relative;width:48px;height:48px;background:#eee}.face img{width:48px;height:48px;display:block}.face.wait::before{content:"";position:absolute;left:9px;top:9px;width:30px;height:30px;background:#d0d6db}.media img{display:block;width:400px;height:300px}.face2{position:relative;width:48px;height:48px}.face2 img{width:48px;height:48px;display:block}.face2.is-b-loading::before{content:"";position:absolute;left:9px;top:9px;width:30px;height:30px;background:#d0d6db}
.media.wait::before{content:"";position:absolute;left:185px;top:135px;width:30px;height:30px;background:#d0d6db;transform:perspective(120px) rotateY(10deg)}
h2{position:relative;display:inline-block}h2::after{content:"";position:absolute;left:0;bottom:-6px;height:4px;width:100%;background:#c33;transform-origin:left;transition:transform .8s}h2.pre::after{transform:scaleX(0)}</style>
<section>Top</section>
<section><div class="media ${live ? 'wait' : ''}"><img alt="" src="${pic}"></div></section>
<section><div class="face ${live ? 'wait' : ''}"><img alt="" ${live ? 'data-src' : 'src'}="${pic}"></div></section>
<section><div class="face2 ${live ? 'is-b-loading' : ''}"><img alt="" src="${pic}"></div></section>
<section><h2 class="${live ? 'pre' : ''}">Underlined heading</h2></section><section>End</section>
<script>${live ? `var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var t=e.target;setTimeout(function(){var i=t.querySelector('img[data-src]');if(i)i.src=i.dataset.src;t.classList.remove('wait');t.classList.remove('pre');t.classList.remove('is-b-loading')},400)}})},{threshold:.2});document.querySelectorAll('.wait,.pre,.is-b-loading').forEach(function(e){io.observe(e)});` : ''}</script>`;
for (const [name, m] of [['live', 1], ['copy', 0]]) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), page(m)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const L = Object.values((await probeMotion(browser, at('live'), 'desktop', { isCopy: true })).__entrances);
  assert.ok(!L.some((e) => Math.abs(e.at.pageY - 1150) < 250), 'the loader going away is not an entrance: ' + JSON.stringify(L));
  assert.ok(!L.some((e) => Math.abs(e.at.pageY - 2060) < 300), 'nor the one over a small picture on its way: ' + JSON.stringify(L));
  assert.ok(!L.some((e) => Math.abs(e.at.pageY - 2960) < 300), 'nor the one its loader still marks as loading after the picture came: ' + JSON.stringify(L));
  assert.ok(L.some((e) => e.how === 'drawn' && Math.abs(e.at.pageY - 3760) < 300), 'the underline is still drawn in: ' + JSON.stringify(L));
  console.log('motion loader mark: ok');
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
