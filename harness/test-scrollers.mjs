// A row the browser scrolls sideways keeps its arrows, its mouse drag and its own timer in the copy, with none of the
// site's code: the capture presses the arrows and pulls the row on the live page, and the copy's player does the same
// (Spence's and Lindsay Letters' product rows, first Shopify round 2026-12-09). The check finds arrows that stopped working.
// Usage: node test-scrollers.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordScrollers, probeScrollArrows, pressSize, SCROLLER_SCRIPT } from './scrollers.mjs';
import { compareBehavior } from './behavior.mjs';

assert.equal(pressSize({ dx: 660, w: 900, step: 220, end: false }), 'n:3');
assert.equal(pressSize({ dx: -450, w: 900, step: 300, end: false }), 'f:-0.5');
assert.equal(pressSize({ dx: 300, w: 900, step: 0, end: true }), 'f:1');

// The "theme": a custom element with unnamed arrow buttons (the back one hidden at the start), a mouse drag, and a
// slideshow that moves on by itself. A product card's own button and a newsletter form's must never be pressed, nor
// a button that opens something: Lindsay Letters' "View Frame Styles" (class frame-preview-link) was pressed as a
// likely "prev" arrow and its window stayed open over the phone page for the rest of the capture (Shopify round 1).
const PAGE = `<!doctype html><style>body{margin:0;font:16px sans-serif}
.row{display:flex;gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;width:900px;scrollbar-width:none}
.row>*{flex:0 0 200px;height:200px;background:#ccd;scroll-snap-align:start}
.arrow{width:40px;height:40px}.arrow[hidden-by-theme]{visibility:hidden}
.show{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;width:900px;scrollbar-width:none}.show>*{flex:0 0 900px;height:300px;scroll-snap-align:start}
</style>
<div class="shopify-section" id="shopify-section-hero"><div class="show" id="show"><div style="background:#fcc">1</div><div style="background:#cfc">2</div><div style="background:#ccf">3</div></div></div>
<div style="height:500px"></div>
<div class="shopify-section" id="shopify-section-products"><product-row>
  <button class="arrow arrow--prev" id="prev" hidden-by-theme>&lt;</button><button class="arrow arrow--next" id="next">&gt;</button>
  <button class="link frame-preview-link" id="frames" aria-controls="frames-window" aria-expanded="false">Frames</button><button class="open-left-panel" id="panel" aria-expanded="false">Sizes</button>
  <div class="row" id="row">${Array.from({ length: 10 }, (_, i) => `<div><a href="/p${i}">Product ${i}</a><button class="card-button--next-day" id="card${i}">Add</button></div>`).join('')}</div>
</product-row></div>
<div class="shopify-section" id="shopify-section-news"><form><button class="arrow-submit" id="send">Go</button></form></div>
<div style="height:900px"></div>
<script>
window.pressed = [];
for (const b of document.querySelectorAll('[id^=card],#send,#frames,#panel')) b.addEventListener('click', (e) => { e.preventDefault(); window.pressed.push(b.id); });
const row = document.getElementById('row'), prev = document.getElementById('prev'), next = document.getElementById('next');
next.onclick = () => row.scrollBy({ left: 660, behavior: 'smooth' }); prev.onclick = () => row.scrollBy({ left: -660, behavior: 'smooth' });
row.addEventListener('scroll', () => { prev.toggleAttribute('hidden-by-theme', row.scrollLeft < 2); next.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 2; });
let d = null; row.addEventListener('mousedown', (e) => { d = { x: e.clientX, at: row.scrollLeft }; row.style.scrollSnapType = 'none'; e.preventDefault(); });
addEventListener('mousemove', (e) => { if (d) row.scrollLeft = d.at - (e.clientX - d.x); }); addEventListener('mouseup', () => { d = null; row.style.scrollSnapType = ''; });
const show = document.getElementById('show'); setInterval(() => { if (show.scrollLeft > 1700) show.scrollTo({ left: 0 }); else show.scrollBy({ left: 900, behavior: 'smooth' }); }, 2000);
</script>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const live = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await live.setContent(PAGE);
const rec = await recordScrollers(live);
assert.equal(rec.arrows, 2, `both arrows found (${JSON.stringify(rec)})`);
assert.equal(rec.drag, 1, 'the row follows a held mouse; the slideshow does not');
assert.equal(rec.auto, 1, 'the slideshow moves by itself');
assert.deepEqual(await live.evaluate(() => window.pressed), [], 'no card or form button was pressed, nor one that opens a window ("preview" is not "prev")');
assert.equal(await live.evaluate(() => document.getElementById('row').scrollLeft), 0, 'the row is back at its start');
const marks = await live.evaluate(() => ({ row: JSON.parse(document.getElementById('row').getAttribute('data-pv-scr')), show: JSON.parse(document.getElementById('show').getAttribute('data-pv-scr')), next: document.getElementById('next').getAttribute('data-pv-scr-by'), prev: document.getElementById('prev').getAttribute('data-pv-scr-by'), prevSt: JSON.parse(document.getElementById('prev').getAttribute('data-pv-scr-st')), nextSt: JSON.parse(document.getElementById('next').getAttribute('data-pv-scr-st')), left: document.querySelectorAll('[data-pv-scq],[data-pv-scb]').length }));
assert.equal(marks.row.drag, 1); assert.equal(marks.show.auto, 2000); assert.equal(marks.show.autoBy, 'n:1');
assert.equal(marks.next, marks.row.id + ':n:3'); assert.equal(marks.prev, marks.row.id + ':n:-3');
assert.deepEqual([marks.prevSt.s.visibility, marks.prevSt.a.visibility, marks.prevSt.e.visibility], ['hidden', 'visible', 'visible']);
assert.deepEqual([marks.nextSt.s.disabled, marks.nextSt.e.disabled], ['', '1']);
assert.equal(marks.left, 0, 'the working marks are taken off');

// The copy: the page as it stood, the site's code gone, our player in its place.
const html = await live.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); return '<!doctype html>' + document.documentElement.outerHTML; });
const mk = async (withPlayer) => { const p = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await p.setContent(html.replace('</body>', (withPlayer ? SCROLLER_SCRIPT : '') + '</body>')); return p; };
const copy = await mk(true);
const x = () => copy.evaluate(() => Math.round(document.getElementById('row').scrollLeft));
const vis = (id) => copy.evaluate((id) => getComputedStyle(document.getElementById(id)).visibility, id);
await copy.evaluate(() => document.getElementById('row').scrollIntoView({ block: 'center' }));
assert.equal(await vis('prev'), 'hidden');
await copy.click('#next'); await copy.waitForTimeout(900);
assert.equal(await x(), 660, 'the forward arrow scrolls three items');
assert.equal(await vis('prev'), 'visible', 'the back arrow shows once the row has moved');
await copy.click('#prev'); await copy.waitForTimeout(900);
assert.equal(await x(), 0); assert.equal(await vis('prev'), 'hidden');
for (let k = 0; k < 4; k++) { await copy.evaluate(() => document.getElementById('next').click()); await copy.waitForTimeout(700); }
assert.equal(await copy.evaluate(() => document.getElementById('next').disabled), true, 'the forward arrow is switched off at the end');
await copy.evaluate(() => { const r = document.getElementById('row'); r.style.scrollBehavior = 'auto'; r.scrollLeft = 0; r.style.scrollBehavior = ''; }); await copy.waitForTimeout(300);
const box = await copy.evaluate(() => { const r = document.getElementById('row').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
await copy.mouse.move(box.x + box.w * 0.7, box.y); await copy.mouse.down(); await copy.mouse.move(box.x + box.w * 0.3, box.y, { steps: 8 });
assert.ok(await x() > 300, 'a held mouse pulls the row');
await copy.mouse.up(); await copy.waitForTimeout(900);
assert.equal((await x()) % 220, 0, 'and it comes to rest on an item');
assert.deepEqual(await copy.evaluate(() => window.pressed || []), []);
await copy.evaluate(() => scrollTo(0, 0));
const seen = new Set(); for (let k = 0; k < 10; k++) { await copy.waitForTimeout(500); seen.add(Math.round(await copy.evaluate(() => document.getElementById('show').scrollLeft) / 900)); }
assert.ok(seen.size >= 2, 'the slideshow moves on by itself');

// The check: the arrows work on the live page and in the copy with the player; without it they are reported.
const anchor = () => { window.__preserveAnchor = (e) => ({ blockId: 'section:' + (e.closest('.shopify-section')?.id || 'page') }); };
const bare = await mk(false);
for (const p of [live, copy, bare]) await p.evaluate(anchor);
const [a, b, c] = [await probeScrollArrows(live), await probeScrollArrows(copy), await probeScrollArrows(bare)];
const key = 'section:shopify-section-products';
assert.equal(a[key]?.n, 2); assert.equal(b[key]?.n, 2); assert.equal(c[key], undefined);
const side = (ar) => ({ animated: {}, videos: [], hover: {}, drag: {}, scroll: {}, at: {}, arrows: Object.fromEntries(Object.entries(ar).map(([k, v]) => [k, v.n])) });
assert.equal(compareBehavior(side(a), side(b), 'desktop')['arrows-lost'].length, 0);
assert.equal(compareBehavior(side(a), side(c), 'desktop')['arrows-lost'].length, 1);

// A sign-up pop-up already marked as marketing still covers the window while the rows are tried: it is out of the
// way of the presses and the drag for that time, and back afterwards (Cranks & Coffee's Klaviyo form, Shopify round 2).
const covered = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await covered.setContent(PAGE + '<div id="pop" data-preserve-promo role="dialog" style="position:fixed;inset:0;z-index:90000;background:rgba(0,0,0,.4)"><form><input type="email"><button>Sign up</button></form></div>');
const recC = await recordScrollers(covered);
assert.equal(recC.arrows, 2, `arrows pressed under a marked pop-up (${JSON.stringify(recC)})`);
assert.equal(recC.drag, 1, 'the row is pulled under a marked pop-up');
assert.deepEqual(await covered.evaluate(() => [getComputedStyle(document.getElementById('pop')).visibility, !!document.getElementById('pv-scroll-pass')]), ['visible', false], 'the pop-up is as it was afterwards');

// The same where the pop-up's own styles say its parts are to be seen whatever holds them (an email app's reset writes
// "visibility: visible" on each): with only the pinned holder marked, the form inside still filled the window and took
// the mouse, and Vino Disco's product pictures, which follow a mouse pull on the live store, were saved as not
// draggable (drag-lost, Shopify working set, 2026-12-26). Other platforms; PRESERVE_OFF=passHidesInside.
{
  const was = [process.env.PRESERVE_PLATFORM, process.env.PRESERVE_OFF];
  const tryIt = async (off) => {
    process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await pg.setContent(PAGE + '<div id="pop" data-preserve-promo role="dialog" style="position:fixed;inset:0;z-index:90000"><style>#pop form{visibility:visible;pointer-events:auto}</style><form style="position:absolute;inset:0;background:rgba(80,10,20,.9)"><input type="email"><button>Sign up</button></form></div>');
    const r = await recordScrollers(pg); await pg.close(); return r;
  };
  try {
    const on = await tryIt();
    assert.equal(on.drag, 1, `the row is pulled under a marked pop-up whose parts insist on being seen (${JSON.stringify(on).slice(0, 200)})`);
    const off = await tryIt('passHidesInside');
    assert.equal(off.drag, 0, 'the rule off: the pull lands on the pop-up, as before');
  } finally { for (const [k, v] of [['PRESERVE_PLATFORM', was[0]], ['PRESERVE_OFF', was[1]]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}

// A back arrow the theme takes out of the layout while the row rests at its start (Horizon's product rows: display
// none until the row has moved) is found beside its forward arrow. Cranks & Coffee's rows went forward in the copy
// and never back (2026-12-10).
const gone = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await gone.setContent(PAGE.replace('.arrow[hidden-by-theme]{visibility:hidden}', '.arrow[hidden-by-theme]{display:none}'));
const recG = await recordScrollers(gone);
assert.equal(recG.arrows, 2, `a back arrow that is display none at the start is found (${JSON.stringify(recG)})`);
assert.equal(await gone.evaluate(() => document.getElementById('prev').getAttribute('data-pv-scr-by')), recG.list.find((x) => x.drag).id + ':n:-3');
// In its copy the arrow's look at each point beats the page's own rules, also one marked important (our stylesheet
// writes the captured state's rules that way: the back arrow showed at the row's end and took no press).
const goneHtml = (await gone.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); return '<!doctype html>' + document.documentElement.outerHTML; })).replace('.arrow[hidden-by-theme]{display:none}', '.arrow[hidden-by-theme]{display:none!important}');
const goneCopy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await goneCopy.setContent(goneHtml.replace('</body>', SCROLLER_SCRIPT + '</body>'));
await goneCopy.evaluate(() => document.getElementById('row').scrollIntoView({ block: 'center' }));
await goneCopy.click('#next'); await goneCopy.waitForTimeout(900);
assert.equal(await goneCopy.evaluate(() => Math.round(document.getElementById('row').scrollLeft)), 660);
await goneCopy.click('#prev', { timeout: 3000 }); await goneCopy.waitForTimeout(900);
assert.equal(await goneCopy.evaluate(() => Math.round(document.getElementById('row').scrollLeft)), 0, 'the back arrow works in the copy');

// A row that hides what overflows but snaps like a scrolling one (the theme moves it itself: Horizon's collection
// list; Light It Up, 2026-12-10) is a row too. In the copy a finger scrolls it as a scrolling box.
const clipped = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await clipped.setContent(PAGE.replace('.row{display:flex;gap:20px;overflow-x:auto;', '.row{display:flex;gap:20px;overflow-x:hidden;'));
const recH = await recordScrollers(clipped);
const rowH = recH.list.find((x) => x.drag);
assert.ok(rowH && rowH.clip === 1 && rowH.arrows.length === 2, `a clipped row that snaps is recorded with its arrows and pull (${JSON.stringify(recH)})`);
const clipHtml = await clipped.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); return '<!doctype html>' + document.documentElement.outerHTML; });
const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
const clipCopy = await phoneCtx.newPage();
await clipCopy.setContent(clipHtml.replace('</body>', SCROLLER_SCRIPT + '</body>'));
assert.equal(await clipCopy.evaluate(() => getComputedStyle(document.getElementById('row')).overflowX), 'auto', 'a finger can scroll it in the copy');
// A pull that takes long (a busy machine) still presses nothing: its click opened a shop's product window for the rest
// of the capture (Hikeep, Shopify working set, 2026-12-29).
const slow = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await slow.setContent(`<!doctype html><body style="margin:0"><div id="row" style="display:flex;overflow-x:auto;width:1000px">${'<div class="c" style="flex:0 0 400px;height:400px;background:#cde">Bike</div>'.repeat(6)}</div><script>
var row=document.getElementById('row');row.addEventListener('mousemove',function(){var t=performance.now();while(performance.now()-t<190);});row.addEventListener('click',function(){window.pressed=(window.pressed||0)+1})</script>`);
const t0 = Date.now(); await recordScrollers(slow, { drag: true }); assert.ok(Date.now() - t0 > 3000, 'the pulls were slow');
assert.equal(await slow.evaluate(() => window.pressed || 0), 0, 'a slow pull presses nothing');
await browser.close();
console.log('scrollers: ok');
