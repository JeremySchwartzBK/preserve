// A slideshow whose code slides its row by writing the row's transform frame by frame (Flickity's own motion) and
// marks the arriving slide in stages. The record holds the row's place before and after, so the copy jumped where the
// live slideshow glides for most of a second (Primitive Skate's hero: "shows gaps while it moves", Shopify working
// set, 2026-12-24). On other platforms the copy glides the row over the stages' time.
// Made-up page. Usage: node test-gallery-staged-glide.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'shopify';
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');
const html = `<!doctype html><style>.gal{position:relative;width:600px;height:300px;overflow:hidden}.row{position:absolute;inset:0}.slide{position:absolute;top:0;width:600px;height:300px}</style>
<body style="margin:0"><section id="shopify-section-a" class="shopify-section" style="height:400px"><div class="gal hero flickity-enabled"><div class="row flickity-slider" style="left: 0px; transform: translateX(0%);">
${[0, 1, 2, 3].map((j) => `<div class="slide${j ? '' : ' is-selected'}" style="left:${j * 600}px;background:${['#a33', '#3a3', '#33a', '#aa3'][j]}"${j ? ' aria-hidden="true"' : ''}>${j}</div>`).join('')}
</div></div></section>
<script id="owner">(function(){var row=document.querySelector('.row'),it=[].slice.call(document.querySelectorAll('.slide')),cur=0;
setInterval(function(){var a=cur,b=cur=(cur+1)%it.length,t0=performance.now();it[a].classList.remove('is-selected');it[b].classList.add('is-selected');it[b].setAttribute('aria-hidden','false');
(function f(now){var p=Math.min(1,(now-t0)/600);row.style.transform='translateX('+(-(a+(b-a)*p)*100)+'%)';if(p<1)requestAnimationFrame(f);else{it[a].setAttribute('aria-hidden','true');it[b].removeAttribute('aria-hidden')}})(t0)},1800)})();</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  await recordGalleries(page, { watchMs: 8000, maxSteps: 12, maxMs: 40000 });
  const cfg = await page.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); return g ? JSON.parse(g.getAttribute('data-pv-gal')) : null; });
  assert.ok(cfg && cfg.tr && cfg.sf, 'the slideshow is recorded with its stages: ' + JSON.stringify(cfg).slice(0, 300));
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const mids = async (off) => {
    const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
    await copy.setContent('<!doctype html>' + saved.replace('</body>', (off ? '<script>window.__pvNoGlide=1</scr' + 'ipt>' : '') + GALLERY_SCRIPT + '</body>'));
    // Five seconds of the copy: where the row stands at each moment. A place between two slides is a glide.
    let mid = 0; const at = new Set();
    for (let k = 0; k < 100; k++) { await copy.waitForTimeout(50); const x = await copy.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.row')).transform).m41); const r = ((-x % 600) + 600) % 600; if (r > 30 && r < 570) mid++; else at.add(Math.round(-x / 600)); }
    await copy.close(); return { mid, at: at.size };
  };
  const on = await mids(false), off = await mids(true);
  assert.ok(on.at >= 2, 'the copy changes slides: ' + JSON.stringify(on));
  assert.ok(on.mid >= 3, 'and the row is seen between slides on its way: ' + JSON.stringify(on));
  assert.equal(off.mid, 0, 'switched off, it jumps: ' + JSON.stringify(off));
  console.log('gallery staged glide: ok');
} finally { await browser.close(); }
