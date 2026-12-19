// Two galleries on one page: the steps of one are not written as a look for the parts of the other. Our stylesheet
// shows each step of a gallery once, then puts the gallery back, and writes down everything that looks different from
// the page at rest. A picture that is marked "shown" only once its slide has come round has the mark on in the page at
// rest; putting the gallery back to its opening look took the mark off, unseen, and the picture was then written
// see-through for every later step, the other gallery's too: on a phone a text carousel's next card never appeared
// (spot check 4, 2026-12-18). Made-up page.
// Usage: node test-own-css-gallery-apart.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';
import { ownCss } from './own-css.mjs';

const px = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${c}"/></svg>`);
const gal = (id) => `<section class="page-section" data-section-id="${id}" style="height:400px"><div class="gallery-slideshow" id="${id}"><div class="gallery-slideshow-list">
${[0, 1, 2].map((j) => `<figure class="gallery-slideshow-item"${j === 0 ? ' data-active="true"' : ''}><img class="src preFade${j === 0 ? ' fadeIn' : ''}" src="${px(['#a33', '#3a3', '#33a'][j])}"></figure>`).join('')}
</div><div class="controls"><button class="gallery-slideshow-control-btn" data-previous="" aria-label="Previous Slide" style="position:absolute;left:0;top:140px;z-index:5">&lt;</button>
<button class="gallery-slideshow-control-btn" data-next="" aria-label="Next Slide" style="position:absolute;right:0;top:140px;z-index:5">&gt;</button></div></div></section>`;
const html = `<!doctype html><html><head><style>
.gallery-slideshow{position:relative;width:600px;height:300px}
.gallery-slideshow-item{position:absolute;inset:0;margin:0;visibility:hidden}.gallery-slideshow-item[data-active=true]{visibility:visible}
.src{display:block;width:100%;height:100%}.preFade{opacity:0}.preFade.fadeIn{opacity:1}
</style></head><body style="margin:0">${gal('one')}${gal('two')}
<script id="owner">document.querySelectorAll('.gallery-slideshow').forEach(function(g){var it=[].slice.call(g.querySelectorAll('.gallery-slideshow-item')),cur=0;
function go(d){it[cur].setAttribute('data-active','false');cur=(cur+d+3)%3;it[cur].setAttribute('data-active','true');it[cur].firstElementChild.classList.add('fadeIn')}
g.querySelector('button[data-next]').onclick=function(){go(1)};g.querySelector('button[data-previous]').onclick=function(){go(-1)}});</script></body></html>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 2500, maxSteps: 12, maxMs: 30000 });
  assert.equal(out.length, 2, 'both galleries are recorded: ' + JSON.stringify(out));
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvoga-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), '<!doctype html>' + saved.replace('</body>', GALLERY_SCRIPT + '</body>'));
  const r = await ownCss(stage);
  for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const copy = await browser.newPage({ viewport: { width: 900, height: 900 } });
  await copy.goto('file://' + path.join(stage, 'desktop.html')); await copy.waitForTimeout(500);
  const look = () => copy.evaluate(() => ['one', 'two'].map((id) => [...document.querySelectorAll('#' + id + ' .gallery-slideshow-item')].map((e) => (getComputedStyle(e).visibility === 'visible' ? 1 : 0) * +(+getComputedStyle(e.firstElementChild).opacity).toFixed(2))));
  assert.deepEqual(await look(), [[1, 0, 0], [1, 0, 0]], 'both open on their first slide');
  await copy.click('#two button[data-next]'); await copy.waitForTimeout(3200);
  assert.deepEqual(await look(), [[1, 0, 0], [0, 1, 0]], 'the second gallery moving on leaves the first as it was');
  await copy.click('#one button[data-next]'); await copy.waitForTimeout(3200);
  assert.deepEqual(await look(), [[0, 1, 0], [0, 1, 0]], 'and the first still shows its next slide in full');
  console.log('own-css gallery apart: ok');
} finally { await browser.close(); }
process.exit(0);
