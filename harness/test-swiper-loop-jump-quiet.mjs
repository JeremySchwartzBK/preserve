// A looped row in the copy keeps twin cards at both ends; after a move onto a twin, build.mjs SLIDER_SCRIPT jumps to
// the card itself, unseen. Where the card in front carries a look that fades in (a photo behind the first card of
// bxc-security.com's industries row), the card jumped to faded it in a second time, so the photo blinked off and on
// after every "previous" (second Webflow clean test, 2026-12-26; the check read 16% bare background mid-move).
// The jump now gives the cards their new look at once. window.__pvNoSnapQuiet = as before.
// Made-up page. Usage: node test-swiper-loop-jump-quiet.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { SLIDER_SCRIPT } from './build.mjs';

const card = (j, d) => `<div class="swiper-slide${d ? ' swiper-slide-duplicate' : ''}${!d && j === 0 ? ' swiper-slide-active' : ''}" data-swiper-slide-index="${j}"><i class="ph"></i>${j + 1}</div>`;
const set = (d) => [0, 1, 2, 3].map((j) => card(j, d)).join('');
const html = (off) => `<!doctype html><body style="margin:0"><style>.swiper{overflow:hidden;width:600px}.swiper-wrapper{display:flex}
.swiper-slide{flex:0 0 300px;height:120px;position:relative}.ph{position:absolute;inset:0;background:#246;opacity:0;transition:opacity .2s linear}.swiper-slide-active .ph{opacity:1}
a{display:inline-block;width:40px;height:40px;background:#333}</style>
<div class="swiper swiper-initialized" id="a" data-pv-swiper='{"id":0,"effect":"slide","speed":300,"loop":true,"autoplay":0,"autoHeight":false,"spv":2,"gap":0}'>
<div class="swiper-wrapper" style="transform:translate3d(-1200px,0px,0px)">${set(true)}${set(false)}${set(true)}</div></div>
<a class="prev" data-pv-swiper-prev="0" href="#"></a><a class="next" data-pv-swiper-next="0" href="#"></a>
${off ? '<script>window.__pvNoSnapQuiet=1</script>' : ''}${SLIDER_SCRIPT}</body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const run = async (off) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 400 } }); await page.setContent(html(off)); await page.waitForTimeout(500);
  const front = () => page.evaluate(() => { const e = document.querySelector('.swiper-slide-active'); const r = e.getBoundingClientRect();
    return { twin: e.classList.contains('swiper-slide-duplicate'), x: Math.round(r.left), n: e.textContent.trim(), ph: +getComputedStyle(e.querySelector('.ph')).opacity }; });
  const a = await front();
  const q = await (await page.$('.prev')).boundingBox(); await page.mouse.click(q.x + 20, q.y + 20);
  // The move takes 300 ms and the jump follows 30 ms later: watch the photo of whatever card is in front until 450 ms.
  const seen = []; const t0 = Date.now();
  while (Date.now() - t0 < 520) { const f = await front(); seen.push([Date.now() - t0, f.twin, f.ph]); await page.waitForTimeout(12); }
  const b = await front(); await page.close();
  return { a, b, seen };
};
{
  const { a, b, seen } = await run(false);
  assert.deepEqual([a.n, a.x, a.twin], ['1', 0, false], 'at rest the first card is in front: ' + JSON.stringify(a));
  assert.deepEqual([b.n, b.x, b.twin, b.ph], ['4', 0, false, 1], '"previous" ends on the last card itself, photo showing: ' + JSON.stringify(b));
  const after = seen.filter((s) => s[0] > 250 && !s[1]);
  assert.ok(after.length > 3, 'the jump to the card itself was seen: ' + JSON.stringify(seen));
  assert.ok(after.every((s) => s[2] > 0.95), 'the photo does not fade in again after the jump: ' + JSON.stringify(after));
}
{
  const { b, seen } = await run(true);
  const after = seen.filter((s) => s[0] > 250 && !s[1]);
  assert.ok(after.some((s) => s[2] < 0.8), 'switched off: the photo fades in a second time, as before: ' + JSON.stringify(after));
  assert.equal(b.n, '4');
}
await browser.close();
console.log('swiper loop jump quiet: ok');
process.exit(0);
