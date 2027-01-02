// A slideshow whose slides sit side by side in a scrolling box, each slide's picture see-through until the slide is
// "is-active". The site moves the box on a timer and gives the name by its own count. The copy's player scrolled from
// slide to slide and the name stayed on the slide that was saved with it: the other slide came by as an empty band,
// and the check read "a slideshow that plays by itself on the live page stays still" (Opro Mouthguards' hero,
// Shopify held-back stores, 2026-12-22). The capture learns the name from the site's own steps and the player moves
// it to the slide the row stands on. Usage: node test-scrollers-here.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordScrollers, SCROLLER_SCRIPT } from './scrollers.mjs';

const PAGE = `<!doctype html><html><head><style>body{margin:0}
.show{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;width:900px;scrollbar-width:none}.show>*{flex:0 0 900px;height:300px;scroll-snap-align:start}
.slide .pic{height:100%;opacity:0;transition:opacity .2s}.slide.is-active[aria-hidden="false"] .pic{opacity:1}
</style></head><body>
<slide-show><div class="show" id="show"><div class="slide is-active" aria-hidden="false" aria-label="1 of 3"><div class="pic" style="background:#246"></div></div><div class="slide" aria-hidden="true" tabindex="-1" aria-label="2 of 3"><div class="pic" style="background:#a63"></div></div><div class="slide" aria-hidden="true" tabindex="-1" aria-label="3 of 3"><div class="pic" style="background:#3a6"></div></div></div><p>Reviews <b id="other">1</b> <span id="n">01</span><i>/</i><span id="all">3</span> <em id="both">1 / 3</em></p></slide-show>
<div style="height:1500px"></div>
<script>document.getElementById('show').addEventListener('scroll',function(){var b=Math.round(this.scrollLeft/900)+1;document.getElementById('n').textContent='0'+b;document.getElementById('both').textContent=b+' / 3'});(function(){var s=document.getElementById('show'),k=[].slice.call(s.children),i=0;setInterval(function(){k[i].classList.add('leaving');setTimeout(function(){k[i].classList.remove('leaving','is-active');k[i].setAttribute('aria-hidden','true');k[i].setAttribute('tabindex','-1');i=(i+1)%k.length;k[i].classList.add('is-active');k[i].setAttribute('aria-hidden','false');k[i].removeAttribute('tabindex');s.scrollTo({left:i*900,behavior:'auto'})},200)},2000)})();</script>
</body></html>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
try {
  const run = async (cur) => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(PAGE);
    const rec = await recordScrollers(page, { cur });
    const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
    await page.close();
    const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await copy.setContent(html.replace('</body>', SCROLLER_SCRIPT + '</body>'));
    const seen = new Set(), told = new Set();
    // What shows over six seconds: the slide the box stands on, and whether its picture is drawn.
    for (let t = 0; t < 30; t++) { await copy.waitForTimeout(200); seen.add(await copy.evaluate(() => { const s = document.getElementById('show'), i = Math.round(s.scrollLeft / 900); if (Math.abs(s.scrollLeft - i * 900) > 2) return 'moving'; document.title = [i + 1, document.getElementById('n').textContent, document.getElementById('both').textContent, document.getElementById('all').textContent, document.getElementById('other').textContent].join('|'); return i + ':' + (+getComputedStyle(s.children[i].firstElementChild).opacity > 0.9 ? 'drawn' : 'empty'); })); told.add(await copy.title()); }
    await copy.close(); return { rec, told: [...told].filter(Boolean).sort(), seen: [...seen].filter((x) => x !== 'moving').sort() };
  };
  const a = await run(2);
  // The theme also says which slide shows with aria-hidden and takes the others out of the tab order, and its styles
  // go by that (Opro's phone slideshow kept showing its first picture while the row moved, 2026-12-22).
  assert.deepEqual([...a.rec.list[0].curA].sort(), [['aria-hidden', 'false', 'true'], ['tabindex', null, '-1']], JSON.stringify(a.rec.list));
  assert.deepEqual(a.rec.list[0].cur, ['is-active'], 'the name of the slide that shows is learned, not the one of the slide about to leave: ' + JSON.stringify(a.rec.list));
  assert.ok(a.seen.length >= 2, 'the copy plays: ' + a.seen);
  assert.ok(a.seen.every((x) => /:drawn$/.test(x)), 'every slide the copy rests on shows its picture: ' + a.seen);
  // The number beside the slideshow follows it ("1 / 3"; Finishedge's stopped at 2, 2026-12-30), and other numbers don't.
  assert.ok(a.told.length >= 2 && a.told.every((t) => { const [i, n, both, all, other] = t.split('|'); return n === '0' + i && both === i + ' / 3' && all === '3' && other === '1'; }), 'the counter tells the slide that shows: ' + a.told);
  const c = await run(true);
  assert.ok(c.seen.some((x) => /:empty$/.test(x)), 'with the class name alone a slide comes by empty: ' + c.seen);
  process.env.PRESERVE_OFF = 'rowNumber'; const d = await run(2); delete process.env.PRESERVE_OFF;
  assert.ok(d.told.some((t) => t.split('|')[1] !== '0' + t.split('|')[0]), 'without it the counter stands still: ' + d.told);
  const b = await run(false);
  assert.ok(b.seen.some((x) => /:empty$/.test(x)), 'without it a slide comes by empty: ' + b.seen);
  console.log('scrollers here: ok');
} finally { await browser.close(); }
