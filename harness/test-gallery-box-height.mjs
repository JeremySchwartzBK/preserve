// A carousel box sized in pixels to its tallest slide (Flickity's viewport) follows its slides at any width: Ela
// House's quotes wrap onto more lines at 1024 wide, and the box saved at 288 px crowded them against the arrows below
// (Jeremy 2026-11-30). Slides that are at least as tall as the box (Ela's min-height:100%) are measured with the box
// emptied, else the box saved at 1440 kept them at 472 px at 1024 (live: 390). Capture marks the box and the slides' parent (data-pv-fith, data-pv-fitp); our player sizes the
// box to its tallest slide. Usage: node test-gallery-box-height.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const q = (n) => 'Working with her was a joy from start to finish, and the result is beautiful. '.repeat(n);
const quotes = [q(2), q(4), q(1)];
const html = `<!doctype html><body style="margin:0;font:18px/1.4 serif"><div style="height:100px"></div>
<div class="sqs-block code-block"><article class="c-blog-carousel"><div class="c-blog-carousel__list flickity-enabled" style="position:relative;width:80vw">
<div class="flickity-viewport" style="overflow:hidden;position:relative"><div class="flickity-slider" style="position:absolute;width:100%;height:100%;left:0;transform:translateX(0%)">
${quotes.map((t, j) => `<section class="c-blog-carousel__item${j ? '' : ' is-selected'}" style="position:absolute;left:${j * 100}%;width:100%;min-height:100%"><p style="margin:0">${t}</p></section>`).join('')}
</div></div></div>
<div class="c-blog-carousel__controls"><button class="flickity-button previous" aria-label="Previous">&lt;</button><button class="flickity-button next" aria-label="Next">&gt;</button></div>
</article></div><script id="owner">
var i = 0, s = document.querySelector('.flickity-slider'), items = s.children, v = document.querySelector('.flickity-viewport');
function size() { v.style.height = Math.max.apply(null, [].map.call(items, function (e) { return e.getBoundingClientRect().height; })) + 'px'; }
size(); addEventListener('resize', size);
function go(n) { items[i].classList.remove('is-selected'); i = (n + items.length) % items.length; items[i].classList.add('is-selected'); s.style.transform = 'translateX(' + (-100 * i) + '%)'; }
document.querySelector('.next').onclick = function () { go(i + 1); };
document.querySelector('.previous').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
  assert.ok(Array.isArray(out) && out.some((r) => r.kind === 'c-blog-carousel__list' && r.steps >= 3), 'the carousel is recorded: ' + JSON.stringify(out));
  assert.ok(await page.evaluate(() => !!document.querySelector('.flickity-viewport[data-pv-fith]') && !!document.querySelector('.flickity-slider[data-pv-fitp]')), 'the box and the slides are marked');
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.body.outerHTML; });
  for (const w of [600, 1200, 1600]) {
    const live = await browser.newPage({ viewport: { width: w, height: 800 } }); await live.setContent(html); await live.waitForTimeout(200);
    const want = await live.evaluate(() => document.querySelector('.flickity-viewport').getBoundingClientRect().height); await live.close();
    const copy = await browser.newPage({ viewport: { width: w, height: 800 } });
    await copy.setContent(`<!doctype html><html>${saved.replace('</body>', GALLERY_SCRIPT + '</body>')}</html>`); await copy.waitForTimeout(300);
    const got = await copy.evaluate(() => document.querySelector('.flickity-viewport').getBoundingClientRect().height);
    await copy.click('.next'); await copy.waitForTimeout(800);
    const after = await copy.evaluate(() => document.querySelector('.flickity-viewport').getBoundingClientRect().height); await copy.close();
    assert.ok(Math.abs(got - want) < 2 && Math.abs(after - want) < 2, `${w} wide: the box is as tall as live (${want}): ${got}, after a step ${after}`);
  }
  // Slides that take their height from the box (Shop Memor's phone pictures, 2026-12-04: absolutely placed, height 100%)
  // measure nothing while the box is squeezed to measure them; the box keeps its height instead of staying shut.
  const fill = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await fill.setContent(`<!doctype html><body style="margin:0"><div id="box" data-pv-fith="7" style="position:relative;height:340px"><div id="sl" data-pv-fitp="7">
<div style="position:absolute;inset:0;background:#c33"></div><div style="position:absolute;inset:0;background:#33c"></div></div></div>
<div class="g" data-pv-gal='{"id":7}'></div></body>`);
  const h = await fill.evaluate((src) => { const fp = document.getElementById('sl'), fh = [document.getElementById('box')];
    const body = src.match(/function fitH\(\)\{if\(!fp[^\n]*?\}\)\}/)[0]; new Function('fp', 'fh', body + ';fitH()')(fp, fh); return fh[0].getBoundingClientRect().height; }, GALLERY_SCRIPT);
  await fill.close();
  assert.equal(h, 340, 'a box whose slides fill it keeps its height: ' + h);
  console.log('gallery box height: ok');
} finally { await browser.close(); }
