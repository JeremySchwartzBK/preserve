// Words the gallery's own code rewrites beside it follow the copy's steps: Ela House's recent work shows "1/4", "2/4"...
// between its arrows, and the shown project's title (Jeremy 2026-11-30). Capture reads short text outside the gallery
// in its block at every step (capture.mjs, data-pv-gal-lab, cfg.lab); our player sets it with each step (build.mjs
// GALLERY_SCRIPT). Usage: node test-gallery-labels.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const names = ['House Nine.', 'Muted', 'Soul Tribe'];
const html = `<!doctype html><body style="margin:0;font:20px sans-serif"><div style="height:200px"></div>
<div class="sqs-block code-block"><article class="c-blog-carousel"><div class="c-blog-carousel__list flickity-enabled is-draggable" style="position:relative;width:600px">
<div class="flickity-viewport" style="overflow:hidden;height:200px;position:relative"><div class="flickity-slider" style="position:absolute;width:100%;height:100%;left:0;transform:translateX(0%)">
${names.map((q, j) => `<section class="c-blog-carousel__item${j ? '' : ' is-selected'}" style="position:absolute;left:${j * 100}%;width:100%;height:100%"><img alt="" style="width:100px;height:100px"><p>${q} project</p></section>`).join('')}
</div></div></div>
<div class="c-blog-carousel__controls"><div class="c-blog-carousel__title">House Nine.</div><span class="c-blog-carousel__counter">1/3</span>
<button class="flickity-button previous" aria-label="Previous">&lt;</button><button class="flickity-button next" aria-label="Next">&gt;</button></div>
</article></div><script id="owner">
var i = 0, s = document.querySelector('.flickity-slider'), items = s.children, names = ${JSON.stringify(names)};
function go(n) { items[i].classList.remove('is-selected'); i = (n + items.length) % items.length; items[i].classList.add('is-selected'); s.style.transform = 'translateX(' + (-100 * i) + '%)';
  document.querySelector('.c-blog-carousel__counter').textContent = (i + 1) + '/' + items.length; document.querySelector('.c-blog-carousel__title').textContent = names[i]; }
document.querySelector('.next').onclick = function () { go(i + 1); };
document.querySelector('.previous').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
  const g = Array.isArray(out) && out.find((r) => r.kind === 'c-blog-carousel__list');
  assert.ok(g && g.steps >= 3, 'the carousel is recorded: ' + JSON.stringify(out));
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.body.outerHTML; });
  const cfg = await page.evaluate(() => JSON.parse(document.querySelector('[data-pv-gal]').getAttribute('data-pv-gal')));
  assert.deepEqual(cfg.lab && cfg.lab.map((t) => t.slice(0, 3)).sort(), [['1/3', '2/3', '3/3'], names].sort(), 'the counter and the title are read at every step: ' + JSON.stringify(cfg.lab));
  assert.equal(await page.evaluate(() => document.querySelector('.c-blog-carousel__counter').textContent), '1/3', 'put back as the first step shows it');
  // The copy: the saved page with our player and without the owner's code.
  const copy = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await copy.setContent(`<!doctype html><html>${saved.replace('</body>', GALLERY_SCRIPT + '</body>')}</html>`); await copy.waitForTimeout(300);
  const read = () => copy.evaluate(() => [document.querySelector('.c-blog-carousel__counter').textContent, document.querySelector('.c-blog-carousel__title').textContent]);
  await copy.click('.next'); await copy.waitForTimeout(900); const a = await read();
  await copy.click('.next'); await copy.waitForTimeout(900); const b = await read();
  await copy.click('.previous'); await copy.waitForTimeout(900); const c = await read();
  assert.deepEqual([a, b, c], [['2/3', 'Muted'], ['3/3', 'Soul Tribe'], ['2/3', 'Muted']], 'the copy counts along with its arrows');
  console.log('gallery labels: ok');
} finally { await browser.close(); }
