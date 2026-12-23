// Photos that fade and rise in step with the scroll, heavily smoothed, are kept as tied to the scroll; a part that
// comes in once and stays is still not. Kintsugi Health's six collage photos (a Webflow interaction with smoothing)
// ease toward their place so slowly that the recorder's wait ends a few hundredths short of it, from below going
// down and from above coming up, and in the stretch where they change they stand somewhere else coming up than going
// down. The look back up the page allowed a fade a hundredth, so the photos were taken for one-time reveals: five of
// six kept in one run, two in the next, the rest saved unseen at the start of their fade (Webflow working set,
// 2026-12-23). Now a fade gets a twentieth of its travel, as a move does, and inside the stretch where a piece
// changes any reading between its two ends passes. PRESERVE_OFF=scrollFadeEased restores the old look back.
// Usage: node test-scroll-linked-eased-fade.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';

// Three photos a recorder step apart, so that whichever places the look back up lands on, one of them is read just
// past the end of its fade. Each eases a little every frame toward where the scroll puts it.
const html = `<!doctype html><html><style>body{margin:0}section{height:6000px;background:linear-gradient(#fff,#ddd)}
.photo,#once{position:absolute;left:100px;width:300px;height:180px;background:#8cf}</style>
<div class="photo" style="top:2000px"></div><div class="photo" style="top:2200px;left:450px"></div><div class="photo" style="top:2400px;left:800px"></div>
<div id="once" style="top:4200px;opacity:0;transform:translateY(40px);transition:opacity .3s,transform .3s"></div>
<section></section>
<script>var P=[].slice.call(document.querySelectorAll('.photo')),cur=P.map(function(){return 0});
(function f(){P.forEach(function(e,i){var top=e.offsetTop-scrollY,t=Math.max(0,Math.min(1,(innerHeight*0.9-top)/300));cur[i]+=(t-cur[i])*0.02;
e.style.opacity=cur[i].toFixed(4);e.style.transform='translate3d(0,'+(64*(1-cur[i])).toFixed(3)+'px,0)'});requestAnimationFrame(f)})();
new IntersectionObserver(function(es,o){es.forEach(function(x){if(x.isIntersecting){x.target.style.opacity='1';x.target.style.transform='none';o.disconnect()}})}).observe(document.getElementById('once'));
</script></html>`;

const browser = await launch();
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'scrollFadeEased'; else delete process.env.PRESERVE_OFF;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(500);
  await scrollLinked(page);
  const got = await page.evaluate(() => ({ photos: [...document.querySelectorAll('.photo')].map((e) => e.getAttribute('data-pv-scroll')), once: document.getElementById('once').getAttribute('data-pv-scroll') }));
  await page.close(); return got;
};
const on = await run(false);
assert.ok(on.photos.every(Boolean), 'all three photos are kept as tied to the scroll: ' + JSON.stringify(on.photos.map((p) => !!p)));
const pts = JSON.parse(on.photos[0]);
assert.ok(pts[0][2] < 0.05 && pts.some((p) => p[2] > 0.9), 'from unseen to shown: ' + on.photos[0].slice(0, 300));
assert.equal(on.once, null, 'the part that comes in once and stays is not tied to the scroll');
const off = await run(true);
assert.ok(off.photos.some((p) => !p), 'with the rule off a photo is taken for a one-time reveal, as before: ' + JSON.stringify(off.photos.map((p) => !!p)));
await browser.close();
console.log('ok: smoothed fades tied to the scroll are kept, a one-time reveal is not');
process.exit(0);
