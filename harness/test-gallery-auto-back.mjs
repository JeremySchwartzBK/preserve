// A slideshow that plays by itself and has arrows. Going forward the new slide fades in on top; going back the
// earlier slide is shown at once beneath and the current one fades out on top. The capture noted the stages of a
// change only for slideshows it steps by pressing, so one on a timer had no record for its back arrow and the copy
// played the forward change for it (a pale flash on a template's full-width slideshow, 2026-12-22). Made-up page.
// Usage: node test-gallery-auto-back.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const px = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${c}"/></svg>`);
const html = `<!doctype html><style>
.gallery-slideshow{position:relative;width:600px;height:300px}
.gallery-slideshow-item{position:absolute;inset:0;margin:0;visibility:hidden;z-index:0}.gallery-slideshow-item[data-active=true]{visibility:visible}
.gallery-slideshow-item[data-next=true]{z-index:1}
.src{display:block;width:100%;height:100%;opacity:0}.gallery-slideshow-item[data-next=true] .src{transition:opacity .5s linear}.gallery-slideshow-item[data-in=true] .src{opacity:1}
</style><body style="margin:0"><section class="page-section" data-section-id="s1" style="height:400px"><div class="gallery-slideshow"><div class="gallery-slideshow-list">
${[0, 1, 2].map((j) => `<figure class="gallery-slideshow-item" data-n="${j}" ${j === 0 ? 'data-active="true" data-in="true" data-next="true"' : 'data-active="false" data-in="false" data-next="false"'}><img class="src" src="${px(['#a33', '#3a3', '#33a'][j])}"></figure>`).join('')}
</div><div class="controls"><button class="gallery-slideshow-control-btn" data-previous="" aria-label="Previous Slide" style="position:absolute;left:0;top:140px;z-index:5">&lt;</button>
<button class="gallery-slideshow-control-btn" data-next="" aria-label="Next Slide" style="position:absolute;right:0;top:140px;z-index:5">&gt;</button></div></div></section>
<script id="owner">(function(){var it=[].slice.call(document.querySelectorAll('.gallery-slideshow-item')),cur=0,busy=false,timer;
function set(e,a,i,n){e.setAttribute('data-active',a);e.setAttribute('data-in',i);e.setAttribute('data-next',n)}
function go(d){if(busy)return;busy=true;var a=it[cur],b=it[cur=(cur+d+3)%3];
if(d>0){set(b,'false','false','true');a.setAttribute('data-next','false');setTimeout(function(){b.setAttribute('data-active','true');setTimeout(function(){b.setAttribute('data-in','true')},0)},0)}
else{set(b,'true','true','false');a.setAttribute('data-next','true');setTimeout(function(){a.setAttribute('data-in','false')},0)}
setTimeout(function(){set(a,'false','false','false');if(d<0)b.setAttribute('data-next','true');busy=false},600)}
function auto(){clearInterval(timer);timer=setInterval(function(){go(1)},5000)}
document.querySelector('button[data-next]').onclick=function(){go(1);auto()};document.querySelector('button[data-previous]').onclick=function(){go(-1);auto()};auto()})();</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 9000, maxSteps: 12, maxMs: 30000 });
  const r = out.find((x) => x.transit);
  assert.ok(r, 'the stages are noted: ' + JSON.stringify(out));
  assert.equal(r.how, 'timer', 'it is taken as playing by itself: ' + JSON.stringify(r));
  if ((process.env.PRESERVE_OFF || '').split(',').includes('galleryAutoBack')) { assert.equal(r.transit[1], 0, 'switched off: no record for the back arrow'); console.log('gallery auto back: off'); process.exit(0); }
  assert.ok(r.transit[0] >= 1 && r.transit[1] >= 1, 'for the timer\'s change and for the back arrow: ' + JSON.stringify(r));

  // The copy: the owner's script gone, our player in its place.
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', GALLERY_SCRIPT + '</body>')); await copy.waitForTimeout(300);
  const look = () => copy.evaluate(() => [...document.querySelectorAll('.gallery-slideshow-item')].map((e) => { const c = getComputedStyle(e); return { on: c.visibility === 'visible', o: +getComputedStyle(e.firstElementChild).opacity, z: +c.zIndex || 0 }; }));
  const rest = async () => (await look()).map((x, i) => (x.on && x.o > 0.99 ? i : -1)).filter((i) => i >= 0).join('+');
  const at = +(await rest()); assert.ok(at >= 0 && at <= 2, 'it opens on one slide: ' + JSON.stringify(await look()));
  const back = (at + 2) % 3;
  await copy.click('button[data-previous]'); await copy.waitForTimeout(250);
  const l = await look();
  assert.ok(l[back].on && l[back].o > 0.99, 'back: the earlier slide is shown at once, whole: ' + JSON.stringify(l));
  assert.ok(l[at].on && l[at].o > 0.1 && l[at].o < 0.9, 'the current one is part way through fading out: ' + JSON.stringify(l));
  assert.ok(l[at].z > l[back].z, 'on top of it: ' + JSON.stringify(l));
  await copy.waitForTimeout(700); assert.equal(await rest(), String(back), 'and it rests on the earlier slide alone');
  await copy.click('button[data-next]'); await copy.waitForTimeout(250);
  const f = await look();
  assert.ok(f[back].on && f[back].o > 0.99 && f[at].on && f[at].o > 0.1 && f[at].o < 0.9 && f[at].z > f[back].z, 'forward: the new slide fades in on top of the whole old one: ' + JSON.stringify(f));
  await copy.waitForTimeout(700); assert.equal(await rest(), String(at), 'and it rests there');
  console.log('gallery auto back: ok');
} finally { await browser.close(); }
process.exit(0);
