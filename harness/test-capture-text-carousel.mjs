// A carousel of words alone (quotes in a Flickity carousel, no pictures) is recorded like any other, so the copy's
// player can step and swipe it: Ela House's "kind words" carousel was left out and couldn't be swiped in the copy
// (capture.mjs recordGalleries, 2026-11-28). Usage: node test-capture-text-carousel.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';

const quotes = ['A joy to work with.', 'Our new home is perfect.', 'Thoughtful from start to finish.'];
const html = `<!doctype html><body style="margin:0;font:20px sans-serif"><div style="height:200px"></div>
<article class="c-blog-carousel"><div class="c-blog-carousel__list flickity-enabled is-draggable" style="position:relative;width:600px">
<div class="flickity-viewport" style="overflow:hidden;height:200px;position:relative"><div class="flickity-slider" style="position:absolute;width:100%;height:100%;left:0;transform:translateX(0%)">
${quotes.map((q, j) => `<section class="c-blog-carousel__item${j ? '' : ' is-selected'}" style="position:absolute;left:${j * 100}%;width:100%;height:100%"><p>${q}</p></section>`).join('')}
</div></div>
<button class="flickity-button previous" aria-label="Previous">&lt;</button><button class="flickity-button next" aria-label="Next">&gt;</button>
</div></article><script>
var i = 0, s = document.querySelector('.flickity-slider'), items = s.children;
function go(n) { items[i].classList.remove('is-selected'); i = (n + items.length) % items.length; items[i].classList.add('is-selected'); s.style.transform = 'translateX(' + (-100 * i) + '%)'; }
document.querySelector('.next').onclick = function () { go(i + 1); };
document.querySelector('.previous').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 8, maxMs: 20000 });
const g = Array.isArray(out) && out.find((r) => r.kind === 'c-blog-carousel__list');
assert.ok(g, 'the quotes carousel is recorded: ' + JSON.stringify(out));
assert.equal(g.how, 'arrow', 'stepped by its arrows');
assert.ok(g.steps >= 3, `every quote is a step (${g.steps})`);
assert.ok(await page.evaluate(() => !!document.querySelector('.c-blog-carousel__list[data-pv-gal]')), 'marked for the copy');
await browser.close();
console.log('capture-text-carousel: ok');
