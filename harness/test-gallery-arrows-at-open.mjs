// A row's arrow that the site switches off while we step it (back on its first slide after our presses, the site
// marks "previous" disabled and grey) is noted with how it looked when the page opened, and the copy's build puts that
// look back: a disabled button takes no press, and a visitor on the live page sees it on. Snøhetta's project row,
// held-back custom sites, 2026-12-26 (it never switches "previous" off until something has been pressed). Switched
// off (PRESERVE_OFF=arrowsRestLook) the copy keeps it switched off.
// Usage: node test-gallery-arrows-at-open.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { arrowsAtOpen } = await import('./build.mjs');
const cards = Array.from({ length: 5 }, (_, i) => `<div class="card" style="flex:0 0 400px;height:240px;background:hsl(${i * 60},60%,70%)">Project ${i + 1}</div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:3000px}.row{margin:200px 40px 0;width:800px}.vp{overflow:hidden}.track{display:flex;transition:transform .2s}.grey{color:#777}</style></head><body>
<div class="row"><div class="vp"><div class="track" style="transform:translateX(0px)">${cards}</div></div>
<div class="nav"><button class="arrow" aria-label="Previous slide" onclick="go(-1)">‹</button><button class="arrow" aria-label="Next slide" onclick="go(1)">›</button></div></div>
<script>var at=0,P=document.querySelector('[aria-label="Previous slide"]');function go(d){at=Math.max(0,Math.min(4,at+d));document.querySelector('.track').style.transform='translateX('+(-400*at)+'px)';P.disabled=at===0;P.classList.toggle('grey',at===0)}</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(html);
  const all = await recordGalleries(p, { watchMs: 1500 });
  assert.ok(all.some((x) => x.steps >= 2 && x.how === 'arrow'), 'the row is recorded by its arrows: ' + JSON.stringify(all).slice(0, 300));
  const saved = await p.evaluate(() => document.documentElement.outerHTML);
  const $ = cheerio.load(saved), prev = () => $('[aria-label="Previous slide"]');
  assert.ok(prev().is('[disabled]') && prev().hasClass('grey'), 'live, our presses left "previous" switched off');
  assert.ok(prev().attr('data-pv-arrow0'), 'its look at opening is noted');
  assert.equal(arrowsAtOpen($), 1);
  assert.ok(!prev().is('[disabled]') && !prev().hasClass('grey') && prev().hasClass('arrow') && prev().is('[data-pv-gal-prev]'), 'the copy has it on, as it opened: ' + $.html(prev()));
  process.env.PRESERVE_OFF = 'arrowsRestLook';
  const $o = cheerio.load(saved); arrowsAtOpen($o);
  assert.ok($o('[aria-label="Previous slide"]').is('[disabled]'), 'switched off, the copy keeps it off');
  console.log('gallery arrows at open: ok');
} finally { await b.close(); }
process.exit(0);
