// Our gallery player leaves no slide marked current once it has moved on: it used to clear only the classes and
// attributes the FIRST slide had, so every visited slide kept "is-selected" and the first never lost "aria-hidden",
// and anything reading the current slide off the page (Ela House's 1/4 counter) went wrong (trial, 2026-11-30).
// Usage: node test-gallery-stale-class.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0;font:18px/1.4 serif"><div style="height:100px"></div>
<div class="sqs-block code-block"><article class="c-blog-carousel"><div class="c-blog-carousel__list flickity-enabled" style="position:relative;width:80vw">
<div class="flickity-viewport" style="overflow:hidden;position:relative;height:200px"><div class="flickity-slider" style="position:absolute;width:100%;left:0;transform:translateX(0%)">
${[0, 1, 2, 3].map((j) => `<section class="c-blog-carousel__item${j ? '' : ' is-selected'}"${j ? ' aria-hidden="true"' : ''} style="position:absolute;left:${j * 100}%;width:100%;height:200px;background:hsl(${j * 80},60%,60%)">Slide ${j + 1}</section>`).join('')}
</div></div></div>
<div class="c-blog-carousel__controls"><button class="flickity-button previous" aria-label="Previous">&lt;</button><button class="flickity-button next" aria-label="Next">&gt;</button></div>
</article></div><script id="owner">
var i = 0, s = document.querySelector('.flickity-slider'), items = s.children;
function go(n) { items[i].classList.remove('is-selected'); items[i].setAttribute('aria-hidden', 'true'); i = (n + items.length) % items.length; items[i].classList.add('is-selected'); items[i].removeAttribute('aria-hidden'); s.style.transform = 'translateX(' + (-100 * i) + '%)'; }
document.querySelector('.next').onclick = function () { go(i + 1); };
document.querySelector('.previous').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
  assert.ok(Array.isArray(out) && out.some((r) => r.steps >= 4), 'the carousel is recorded: ' + JSON.stringify(out));
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.body.outerHTML; });
  const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await copy.setContent(`<!doctype html><html>${saved.replace('</body>', GALLERY_SCRIPT + '</body>')}</html>`); await copy.waitForTimeout(300);
  const state = () => copy.evaluate(() => [...document.querySelectorAll('.c-blog-carousel__item')].map((e) => (e.classList.contains('is-selected') ? 'S' : '-') + (e.hasAttribute('aria-hidden') ? 'h' : 'v')).join(' '));
  const seen = [await state()];
  for (let k = 0; k < 3; k++) { await copy.click('.next'); await copy.waitForTimeout(900); seen.push(await state()); }
  await copy.close();
  const one = (st) => st.split(' ').filter((x) => x === 'Sv').length === 1 && st.split(' ').filter((x) => x[0] === 'S' || x[1] === 'v').length === 1;
  assert.ok(seen.every(one), 'exactly one slide is current (selected and not hidden) at every step: ' + JSON.stringify(seen));
  assert.deepEqual(seen.map((st) => st.split(' ').indexOf('Sv')), [0, 1, 2, 3], 'and it is the right one: ' + JSON.stringify(seen));
  console.log('gallery stale class: ok');
} finally { await browser.close(); }
