// The words that change with a slideshow's pictures can sit beside the slideshow, not inside it. SoccerMaxx's hero is
// a carousel of pictures with a deck of word blocks laid over it from outside: the shown block fades out, the next one
// is switched on by an attribute, and it fades in. The recorder kept nothing of the switch, so the phone copy opened on
// the first picture with the second slide's block and no heading, and its words never changed.
// (Shopify working set, 2026-12-26). Usage: node test-gallery-words-beside.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const SITE = `<script id="site">
var i = 0, sl = document.querySelector('.flickity-slider'), W = [].slice.call(document.querySelectorAll('.word'));
function show(k) { var old = i; i = (k + 3) % 3; sl.style.transform = 'translateX(' + (-100 * i) + '%)';
  W[old].firstElementChild.style.opacity = '0';
  setTimeout(function () { W.forEach(function (w, j) { w.setAttribute('aria-current', j === i ? 'true' : 'false'); }); setTimeout(function () { W[i].firstElementChild.style.opacity = '1'; }, 60); }, 250); }
document.querySelector('.arrow.right').onclick = function () { show(i + 1); };
document.querySelector('.arrow.left').onclick = function () { show(i - 1); };
</script>`;
const html = `<!doctype html><style>.word{display:none}.word[aria-current=true]{display:block}.word h2{transition:opacity .2s;margin:0}</style><body style="margin:0"><div id="shopify-section-hero" class="shopify-section">
<div class="holder" style="position:relative;width:800px;height:400px">
<div class="slideshow flickity-enabled" style="width:800px;height:400px;overflow:hidden;position:relative"><div class="flickity-slider" style="position:absolute;width:100%;height:100%;transition:transform .3s">
${[0, 1, 2].map((j) => `<div class="slide" style="position:absolute;left:${j * 100}%;width:100%;height:400px;background:hsl(${j * 110},60%,50%)"><img alt="" width="800" height="400" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='400'%3E%3Crect width='800' height='400' fill='hsl(${j * 110},60%25,50%25)'/%3E%3C/svg%3E"></div>`).join('')}
</div><button class="arrow left" aria-label="Previous" style="position:absolute;left:0;top:180px;width:40px;height:40px;z-index:2">&lt;</button>
<button class="arrow right" aria-label="Next" style="position:absolute;right:0;top:180px;width:40px;height:40px;z-index:2">&gt;</button></div>
<nav class="words" style="position:absolute;left:60px;bottom:20px;pointer-events:none">${[0, 1, 2].map((j) => `<div class="word" aria-current="${j === 0}"><h2 style="opacity:${j === 0 ? 1 : 0}">Heading ${j + 1}</h2></div>`).join('')}</nav>
</div></div><div style="height:900px"></div>${SITE}</body>`;

const b = await launch();
try {
  const run = async (off) => {
    process.env.PRESERVE_OFF = off;
    const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
    await page.setContent(html); await page.waitForTimeout(300);
    const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 30000 });
    const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
    const c = await b.newPage({ viewport: { width: 1000, height: 700 } });
    await c.setContent(copy); await c.waitForTimeout(400);
    // The picture in place, and the words that can be read.
    const at = () => c.evaluate(() => [[...document.querySelectorAll('.slide')].findIndex((m) => Math.abs(m.getBoundingClientRect().left) < 40),
      [...document.querySelectorAll('.word')].filter((w) => getComputedStyle(w).display !== 'none' && +getComputedStyle(w.firstElementChild).opacity > 0.9).map((w) => w.textContent).join('+')].join(' '));
    const seen = [await at()];
    for (const k of ['right', 'right', 'left']) { await c.click('.arrow.' + k); await c.waitForTimeout(1300); seen.push(await at()); }
    await page.close(); await c.close();
    return { seen, out };
  };
  const [on, off] = [await run(''), await run('wordsBeside')];
  assert.deepEqual(on.seen, ['0 Heading 1', '1 Heading 2', '2 Heading 3', '1 Heading 2'], 'each picture has its own words: ' + JSON.stringify(on));
  assert.notDeepEqual(off.seen, on.seen, 'with the rule off the words are lost');
  console.log('gallery words beside: ok (off: ' + off.seen.join(' | ') + ')');
} finally { await b.close(); }
