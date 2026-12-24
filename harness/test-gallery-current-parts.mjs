// A carousel whose code puts the shown slide's words only in the current slide, and the running dot's progress bar
// only in the current dot, taking them out of the one before (React; Lucid Motors' hero, custom-built sites, round 4,
// 2026-12-23). It seemed to add and remove elements as it moved and was left out: the copy's hero stood still on one
// slide and its arrows and dots did nothing. Now every slide and dot keeps its own in the copy, shown only at the steps
// where it was there live, and the arrows step through them. With PRESERVE_OFF=galleryCurrentParts it is left out as
// before. Usage: node test-gallery-current-parts.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM = 'any';
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const names = ['Air', 'Gravity', 'Sapphire'];
const html = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}.Hero_carousel__x1{position:relative;width:900px;height:420px}
.Hero_slide__a{position:absolute;inset:0;opacity:0;transition:opacity .3s}.Hero_slide__a.Hero_active__b{opacity:1}.Hero_slide__a img{width:900px;height:420px;display:block}
.Hero_content__c{position:absolute;left:40px;bottom:40px;font:32px sans-serif;color:#fff}.Hero_dots__d{position:absolute;right:20px;bottom:20px;display:flex;gap:8px}
.Hero_dot__e{width:40px;height:6px;background:#888;position:relative}.Hero_bar__f{position:absolute;inset:0;background:#fff}</style>
<div style="height:60px"></div><div class="Hero_carousel__x1"><div class="Hero_slides__s">
${names.map((n, i) => `<div class="Hero_slide__a${i ? '' : ' Hero_active__b'}" role="group" aria-roledescription="slide" aria-label="Slide ${i + 1} of 3"><img src="data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='900' height='420'><rect width='900' height='420' fill='${['#c33', '#36c', '#3a6'][i]}'/></svg>`)}"></div>`).join('')}
</div><button class="Hero_nav__p" aria-label="Previous slide" style="position:absolute;left:10px;top:180px">&lt;</button><button class="Hero_nav__p" aria-label="Next slide" style="position:absolute;right:10px;top:180px">&gt;</button>
<div class="Hero_dots__d">${names.map((n, i) => `<button class="Hero_dot__e" aria-label="Go to slide ${i + 1}"></button>`).join('')}</div></div><div style="height:1600px"></div>
<script id="owner">var N=${JSON.stringify(names)},at=0,sl=document.querySelectorAll('.Hero_slide__a'),dots=document.querySelectorAll('.Hero_dot__e');
var mine=null,bar=null;function go(k){at=(k+3)%3;sl.forEach(function(s,i){s.classList.toggle('Hero_active__b',i===at)});if(mine)mine.parentNode.removeChild(mine);
var c=mine=document.createElement('div');c.className='Hero_content__c';c.innerHTML='<h2>Lucid '+N[at]+'</h2><a href="#">Explore</a>';sl[at].appendChild(c);
if(bar)bar.parentNode.removeChild(bar);bar=document.createElement('span');bar.className='Hero_bar__f';dots[at].appendChild(bar)}
go(0);document.querySelectorAll('.Hero_nav__p')[1].onclick=function(){go(at+1)};document.querySelectorAll('.Hero_nav__p')[0].onclick=function(){go(at-1)};
dots.forEach(function(d,i){d.onclick=function(){go(i)}});</script>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const record = async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 3000, maxSteps: 12, maxMs: 30000 });
  return { page, out };
};
try {
  const { page, out } = await record();
  const g = out.find((r) => /carousel/i.test(r.kind || ''));
  assert.ok(g && g.id !== undefined && g.steps === 3 && g.current === 6, 'the carousel is recorded, its three slides and each slide\'s and dot\'s own parts: ' + JSON.stringify(out));
  // The site's own code still runs until the page is saved: its next change must still find the part it put in.
  const err = await page.evaluate(() => { try { document.querySelectorAll('.Hero_nav__p')[1].click(); document.querySelectorAll('.Hero_nav__p')[0].click(); return null; } catch (e) { return String(e); } });
  assert.equal(err, null, 'the site\'s code goes on working after the recording');
  const held = await page.evaluate(() => [...document.querySelectorAll('.Hero_slide__a')].map((s) => s.querySelectorAll('.Hero_content__c[data-pv-cur]').length + ':' + [...s.querySelectorAll('[data-pv-cur]')].map((c) => c.textContent.trim()).join('')));
  assert.deepEqual(held, ['1:Lucid AirExplore', '1:Lucid GravityExplore', '1:Lucid SapphireExplore'], 'every slide holds its own words, once');
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const copy = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', GALLERY_SCRIPT + '</body>')); await copy.waitForTimeout(400);
  const look = () => copy.evaluate(() => ({ on: [...document.querySelectorAll('.Hero_slide__a')].findIndex((s) => s.classList.contains('Hero_active__b')),
    words: [...document.querySelectorAll('.Hero_content__c')].filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.textContent.trim()),
    bars: [...document.querySelectorAll('.Hero_dot__e')].map((d) => [...d.querySelectorAll('.Hero_bar__f')].filter((b) => getComputedStyle(b).display !== 'none').length).join('') }));
  assert.deepEqual(await look(), { on: 0, words: ['Lucid AirExplore'], bars: '100' }, 'the copy opens on the first slide, its words and its dot\'s bar alone');
  await copy.click('button[aria-label="Next slide"]'); await copy.waitForTimeout(500);
  assert.deepEqual(await look(), { on: 1, words: ['Lucid GravityExplore'], bars: '010' }, 'next shows the second slide with its own words and bar');
  await copy.click('button[aria-label="Previous slide"]'); await copy.waitForTimeout(500);
  assert.deepEqual(await look(), { on: 0, words: ['Lucid AirExplore'], bars: '100' }, 'previous goes back');
  await copy.close();
  process.env.PRESERVE_OFF = 'galleryCurrentParts';
  const off = await record();
  const g2 = off.out.find((r) => /carousel/i.test(r.kind || ''));
  const held2 = await off.page.evaluate(() => document.querySelectorAll('.Hero_content__c').length);
  assert.ok(g2 && !g2.current && held2 !== 3, 'with the switch off the slides do not keep their own words (the test sees what it means to): ' + held2 + ' ' + JSON.stringify(off.out));
  console.log('gallery current parts: ok');
} finally { await browser.close(); }
