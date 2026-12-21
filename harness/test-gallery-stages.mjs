// A slideshow that changes slide in stages (Squarespace's gallery-section slideshow, spot check 4, 2026-12-18): the
// slide coming in is marked "waiting" for a moment, then shown, and fades up; the one going out stays marked while it
// fades and is only put away later. A slide wears no marks until first shown, so the round never looks as it did at
// the start again. The capture must note the stages (for "next" and "previous") and where the round joins; the copy
// must fade both ways like the live page and never skip a slide. Made-up page.
// Usage: node test-gallery-stages.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const px = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${c}"/></svg>`);
const html = `<!doctype html><style>
.gallery-slideshow{position:relative;width:600px;height:300px}
.gallery-slideshow-item{position:absolute;inset:0;margin:0;visibility:hidden}.gallery-slideshow-item[data-active=true]{visibility:visible}
.src{display:block;width:100%;height:100%;opacity:0;transition:opacity .5s linear}.gallery-slideshow-item[data-in=true] .src{opacity:1}
</style><body style="margin:0"><section class="page-section" data-section-id="s1" style="height:400px"><div class="gallery-slideshow"><div class="gallery-slideshow-list">
${[0, 1, 2].map((j) => `<figure class="gallery-slideshow-item" data-n="${j}"${j === 2 ? ' data-active="true" data-in="true" data-next="true"' : ''}><img class="src" src="${px(['#a33', '#3a3', '#33a'][j])}"></figure>`).join('')}
</div><div class="controls"><button class="gallery-slideshow-control-btn" data-previous="" aria-label="Previous Slide" style="position:absolute;left:0;top:140px;z-index:5">&lt;</button>
<button class="gallery-slideshow-control-btn" data-next="" aria-label="Next Slide" style="position:absolute;right:0;top:140px;z-index:5">&gt;</button></div></div></section>
<script id="owner">(function(){var it=[].slice.call(document.querySelectorAll('.gallery-slideshow-item')),cur=2,busy=false;
function go(d){if(busy)return;busy=true;var a=it[cur],b=it[cur=(cur+d+3)%3],nx=String(d>0);
b.setAttribute('data-active','false');b.setAttribute('data-in','false');b.setAttribute('data-next',nx);
a.setAttribute('data-in','false');a.setAttribute('data-next',String(d<0));
setTimeout(function(){b.setAttribute('data-active','true');setTimeout(function(){b.setAttribute('data-in','true')},0)},0);
setTimeout(function(){a.setAttribute('data-active','false');busy=false},600)}
document.querySelector('button[data-next]').onclick=function(){go(1)};document.querySelector('button[data-previous]').onclick=function(){go(-1)}})();</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 2500, maxSteps: 12, maxMs: 30000 });
  const r = out.find((x) => x.transit);
  assert.ok(r, 'the stages are noted: ' + JSON.stringify(out));
  assert.ok(r.transit[0] >= 2 && r.transit[1] >= 1, 'for next and for previous: ' + JSON.stringify(r.transit));
  assert.equal(r.join, 2, 'the round joins at the third state, not the first: ' + JSON.stringify(r));
  const cfg = await page.evaluate(() => JSON.parse(document.querySelector('[data-pv-gal]').getAttribute('data-pv-gal')));
  const late = cfg.tr.f.some((en) => en.s.some((x) => x[0] > 400 && x[0] < 900));
  assert.ok(late, 'with the time the outgoing slide is put away: ' + JSON.stringify(cfg.tr.f));

  // The copy: the owner's script gone, our player in its place.
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', GALLERY_SCRIPT + '</body>')); await copy.waitForTimeout(300);
  const look = () => copy.evaluate(() => [...document.querySelectorAll('.gallery-slideshow-item')].map((e) => [getComputedStyle(e).visibility === 'visible' ? 1 : 0, +getComputedStyle(e.firstElementChild).opacity]));
  const shown = async () => (await look()).map((x, i) => (x[0] && x[1] > 0.99 ? i : -1)).filter((i) => i >= 0).join('+');
  assert.equal(await shown(), '2', 'it opens on the slide it was saved on');
  const mid = (l, what) => { const part = l.filter((x) => x[0] && x[1] > 0.1 && x[1] < 0.9); assert.equal(part.length, 2, `${what}: both slides are part way through their fade, none cut: ` + JSON.stringify(l)); };
  await copy.click('button[data-next]'); await copy.waitForTimeout(250); mid(await look(), 'next');
  await copy.waitForTimeout(700); assert.equal(await shown(), '0', 'and it rests on the next slide alone');
  const order = [];
  for (let k = 0; k < 7; k++) { await copy.click('button[data-next]'); await copy.waitForTimeout(750); order.push(await shown()); }
  assert.deepEqual(order, ['1', '2', '0', '1', '2', '0', '1'], 'round and round with no slide skipped: ' + order.join(' '));
  await copy.click('button[data-previous]'); await copy.waitForTimeout(250); mid(await look(), 'previous');
  await copy.waitForTimeout(700); assert.equal(await shown(), '0', 'previous goes back one slide');
  // "Previous" as the first press, from the page as saved: back one slide, with the fade, though no slide but the
  // shown one wears any mark yet.
  const again = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await again.setContent('<!doctype html>' + saved.replace('</body>', GALLERY_SCRIPT + '</body>')); await again.waitForTimeout(300);
  await again.click('button[data-previous]'); await again.waitForTimeout(250);
  const l2 = await again.evaluate(() => [...document.querySelectorAll('.gallery-slideshow-item')].map((e) => [getComputedStyle(e).visibility === 'visible' ? 1 : 0, +getComputedStyle(e.firstElementChild).opacity]));
  mid(l2, 'previous first'); assert.ok(l2[1][0] && l2[2][0], 'from the third slide back to the second: ' + JSON.stringify(l2));
  console.log('gallery stages: ok');
} finally { await browser.close(); }
