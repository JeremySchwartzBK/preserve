// A row's arrow the theme folds away and fades out at the row's end (width 0, opacity 0, set by a mark on the
// box that the theme's code keeps up to date) is folded away at the same ends in the copy, whatever the mark said
// when the page was saved (Half Baked Harvest's header menu showed a "previous" arrow at its start, Shopify round 3).
// Usage: node test-scroller-arrow-fade.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordScrollers, SCROLLER_SCRIPT } from './scrollers.mjs';

const PAGE = `<!doctype html><style>body{margin:0;font:16px sans-serif}
#box{display:flex;width:600px}.row{display:flex;gap:20px;overflow-x:auto;flex:1;scrollbar-width:none}
.row>*{flex:0 0 150px;height:80px;background:#ccd}
.arrow{width:30px;height:40px;padding:0;border:0;overflow:hidden;flex:none}
#box[data-at-start=true] .arrow--prev,#box[data-at-end=true] .arrow--next{width:0;opacity:0;pointer-events:none}
</style>
<div class="shopify-section" id="shopify-section-header"><div id="box" data-at-start="true" data-at-end="false">
<button class="arrow arrow--prev" id="prev" title="Previous">&lt;</button>
<div class="row" id="row">${Array.from({ length: 10 }, (_, i) => `<a href="/c${i}">Link ${i}</a>`).join('')}</div>
<button class="arrow arrow--next" id="next" title="Next">&gt;</button></div></div>
<script>
const row = document.getElementById('row'), box = document.getElementById('box');
const set = () => { box.dataset.atStart = row.scrollLeft <= 1; box.dataset.atEnd = row.scrollLeft >= row.scrollWidth - row.clientWidth - 1; };
row.addEventListener('scroll', set);
document.getElementById('next').onclick = () => { row.scrollLeft += 300; };
document.getElementById('prev').onclick = () => { row.scrollLeft -= 300; };
</script>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const live = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await live.setContent(PAGE);
const rec = await recordScrollers(live); if (process.env.DBG) console.log(JSON.stringify(rec), await live.evaluate(() => document.getElementById("box").outerHTML.replace(/<a.*<\/a>/, "").slice(0, 900)));
const st = await live.evaluate(() => ({ prev: JSON.parse(document.getElementById('prev').getAttribute('data-pv-scr-st')), next: JSON.parse(document.getElementById('next').getAttribute('data-pv-scr-st')) }));
assert.deepEqual([st.prev.s.width, st.prev.a.width, st.prev.s.opacity, st.prev.a.opacity], ['0px', '', '0', ''], 'the back arrow is folded away at the start');
assert.deepEqual([st.next.e.width, st.next.a.width], ['0px', ''], 'the forward arrow is folded away at the end');

// The copy, saved with the box's marks saying "in the middle": both arrows drawn until our player sets them.
const html = await live.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); const b = document.getElementById('box'); b.dataset.atStart = 'false'; b.dataset.atEnd = 'false'; return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await copy.setContent(html.replace('</body>', SCROLLER_SCRIPT + '</body>'));
await copy.waitForTimeout(300);
const w = () => copy.evaluate(() => [document.getElementById('prev').getBoundingClientRect().width, document.getElementById('next').getBoundingClientRect().width]);
assert.deepEqual(await w(), [0, 30], 'at the start only the forward arrow shows');
await copy.click('#next'); await copy.waitForTimeout(900);
assert.deepEqual(await w(), [30, 30], 'on its way both show');
await copy.evaluate(() => { const r = document.getElementById('row'); r.scrollLeft = r.scrollWidth; }); await copy.waitForTimeout(400);
assert.deepEqual(await w(), [30, 0], 'at the end only the back arrow shows');
await browser.close();
console.log('ok test-scroller-arrow-fade');
