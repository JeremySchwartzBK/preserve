// A row of many cards on one long track (Slick's slick-track, Lantern's case cards, 2026-12-17): after a few presses
// the track's own left edge is far off to the left, though the track still fills the gallery. The player measured only
// that left edge to decide what was "near", so from the 7th press on the track jumped to its next place instead of
// sliding (its cards carry their own CSS transition, so the player leaves them to it and moves only the track).
// A part is near when its box overlaps the gallery's neighbourhood, wherever its left edge is.
// Usage: node test-gallery-long-track.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const N = 14, W = 200;
const html = `<!doctype html><body style="margin:0;font:16px sans-serif"><div style="height:100px"></div>
<div class="sliderBox slick-slider slick-initialized" style="position:relative;width:600px;margin-left:100px"><div class="slick-list" style="overflow:hidden">
<div class="slick-track" style="width:${N * W}px;transform:translate3d(0px,0px,0px);display:flex">
${Array.from({ length: N }, (_, j) => `<div class="slick-slide${j ? '' : ' slick-current'}" style="width:${W}px;height:150px;flex:none;transition:.4s"><div style="margin:8px;height:134px;background:hsl(${j * 25},60%,60%)">Card ${j + 1}</div></div>`).join('')}
</div></div><button class="slick-arrow slick-prev" aria-label="Previous">&lt;</button><button class="slick-arrow slick-next" aria-label="Next">&gt;</button></div>
<script id="owner">
var i = 0, t = document.querySelector('.slick-track'), s = t.children;
function go(n) { s[i].classList.remove('slick-current'); i = Math.max(0, Math.min(${N - 3}, n)); s[i].classList.add('slick-current'); t.style.transform = 'translate3d(' + (-${W} * i) + 'px,0px,0px)'; }
document.querySelector('.slick-next').onclick = function () { go(i + 1); };
document.querySelector('.slick-prev').onclick = function () { go(i - 1); };
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 2000, maxSteps: N, maxMs: 30000 });
  assert.ok(Array.isArray(out) && out.some((r) => r.steps >= 10), 'the row is recorded with its steps: ' + JSON.stringify(out));
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.body.outerHTML; });
  const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await copy.setContent(`<!doctype html><html>${saved.replace('</body>', GALLERY_SCRIPT + '</body>')}</html>`); await copy.waitForTimeout(300);
  const card = () => copy.evaluate(() => Math.round(document.querySelector('.slick-track').getBoundingClientRect().left));
  for (let k = 1; k <= 10; k++) {
    await copy.click('.slick-next');
    await copy.waitForTimeout(80);
    const mid = await card();
    await copy.waitForTimeout(900);
    const end = await card();
    assert.ok(Math.abs(mid - end) > 10, `press ${k}: the row slides to its next place (mid ${mid}, end ${end})`);
  }
  console.log('ok: a long track slides on every press');
} finally { await browser.close(); }
