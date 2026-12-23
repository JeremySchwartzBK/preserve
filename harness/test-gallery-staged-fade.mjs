// A slideshow whose code fades slides by writing their opacity frame by frame (Flickity's fade, Augustink's product
// gallery, Shopify held-back stores, 2026-12-23), marking the arriving slide in stages. The copy played the marks in
// their stages but gave the arriving slide its new look only at the last one: the leaving slide went at once and the
// gallery stood empty for the length of the fade at every change. And slides the theme had faded in as the page
// opened were saved with opening records, so in the copy they stayed unseen when their turn came. On other platforms
// the copy now fades both slides over the stages' time, and a part the gallery player dresses keeps no entrance.
// Made-up page. Usage: node test-gallery-staged-fade.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const px = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${c}"/></svg>`);
const html = `<!doctype html><style>.gal{position:relative;width:600px;height:300px}.slide{position:absolute;inset:0}.slide img{display:block;width:100%;height:100%}</style>
<body style="margin:0"><section id="shopify-section-a" class="shopify-section" style="height:400px"><div class="gal product-gallery flickity-enabled">
${[0, 1, 2, 3].map((j) => `<div class="slide${j ? '' : ' is-selected'}" style="opacity: ${j ? 0 : 1};"${j ? ' aria-hidden="true"' : ''}${j === 1 || j === 2 ? ` data-pv-reveal='{"a":[{"k":[{"offset":0,"opacity":"0"},{"offset":1,"opacity":"1"}],"d":400}],"f":-3,"st":17}'` : ''}><img src="${px(['#a33', '#3a3', '#33a', '#aa3'][j])}"></div>`).join('')}
</div></section>
<script id="owner">(function(){var it=[].slice.call(document.querySelectorAll('.slide')),cur=0;
setInterval(function(){var a=it[cur],b=it[cur=(cur+1)%it.length],t0=performance.now();a.classList.remove('is-selected');a.setAttribute('aria-hidden','true');b.classList.add('is-selected');b.setAttribute('aria-hidden','false');
(function f(now){var p=Math.min(1,(now-t0)/500);a.style.opacity=1-p;b.style.opacity=p;if(p<1)requestAnimationFrame(f);else b.removeAttribute('aria-hidden')})(t0)},1600)})();</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
    await page.setContent(html); await page.waitForTimeout(300);
    const out = await recordGalleries(page, { watchMs: 8000, maxSteps: 12, maxMs: 40000 });
    const cfg = await page.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); return g ? JSON.parse(g.getAttribute('data-pv-gal')) : null; });
    const kept = await page.evaluate(() => document.querySelectorAll('.slide[data-pv-reveal]').length);
    const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
    await page.close(); delete process.env.PRESERVE_OFF;
    const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
    await copy.setContent('<!doctype html>' + saved.replace('</body>', GALLERY_SCRIPT + '</body>'));
    // Six seconds of the copy: how much of a slide shows at each moment, and how many slides came by.
    let least = 9; const seen = new Set();
    for (let k = 0; k < 60; k++) { await copy.waitForTimeout(100); const o = await copy.evaluate(() => [...document.querySelectorAll('.slide')].map((e) => +getComputedStyle(e).opacity)); least = Math.min(least, o.reduce((a, b) => a + b, 0)); o.forEach((v, i) => { if (v > 0.95) seen.add(i); }); }
    await copy.close(); return { out, cfg, kept, least, seen: seen.size };
  };
  const a = await run();
  assert.ok(a.cfg && a.cfg.auto && a.cfg.tr, 'the slideshow and its stages are recorded: ' + JSON.stringify(a.out).slice(0, 400));
  assert.equal(a.cfg.sf, 1, 'with the note that its fades are written by code');
  assert.equal(a.kept, 0, 'no slide keeps an entrance record');
  assert.ok(a.seen >= 3, 'the copy plays: ' + a.seen);
  assert.ok(a.least > 0.6, 'and is never empty between two slides: least ' + a.least);
  const b = await run('stagedFade');
  assert.ok(b.kept === 2 && b.least < 0.3, `without the rule the entrance records stay and the gallery stands empty at times: ${b.kept}, ${b.least}`);
  console.log('gallery staged fade: ok');
} finally { await browser.close(); }
