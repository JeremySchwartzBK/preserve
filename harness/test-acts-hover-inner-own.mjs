// A row of product cards that listens for the pointer itself (to show its arrows) holds cards that each listen too
// (to slide to their second picture). The row's own turn, with the pointer on one of its cards, recorded that
// card's pictures sliding, and in the copy pointing anywhere at the row, its arrows included, slid that card
// (Cranks and Coffee, Shopify working set, 2026-12-23). What changes inside an inner part with a hover turn of its
// own is left out of the outer part's record. Usage: node test-acts-hover-inner-own.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const card = (i) => `<div class="card" id="c${i}"><div class="row" id="r${i}"><div class="pic" style="background:#c33"></div><div class="pic" style="background:#36c"></div><div class="pic" style="background:#3a6"></div></div><p>Card ${i}</p></div>`;
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#list{position:relative;width:1000px;height:360px;margin:40px;display:flex}.card{width:280px;flex:none}
.row{display:flex;overflow-x:scroll;scroll-snap-type:x mandatory;scrollbar-width:none;width:280px;height:280px}.pic{flex:none;width:280px;height:280px;scroll-snap-align:start}
#arr{position:absolute;right:0;top:120px;width:60px;height:60px;background:#111;opacity:0}#list[data-on="1"] #arr{opacity:1}</style></head><body>
<div id="list">${[0, 1, 2].map(card).join('')}<div id="arr"></div></div>
${'<p>More of the page under the row.</p>'.repeat(60)}
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  var l = document.getElementById('list');
  l.addEventListener('mouseenter', function () { l.setAttribute('data-on', '1'); }); l.addEventListener('mouseleave', function () { l.setAttribute('data-on', '0'); });
  [0, 1, 2].forEach(function (i) { var c = document.getElementById('c' + i), r = document.getElementById('r' + i);
    c.addEventListener('mouseenter', function () { r.scrollTo({ left: 280, behavior: 'smooth' }); c.setAttribute('data-pic', '1'); });
    c.addEventListener('mouseleave', function () { r.scrollTo({ left: 0, behavior: 'smooth' }); c.setAttribute('data-pic', '0'); }); });
});`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    const html = (await page.content()).replace(/<script src="https:\/\/theme.test\/site.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
    const copy = await ctx.newPage();
    await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await copy.goto('https://copy.test/'); await sleep(300);
    const rows = () => copy.evaluate(() => [[0, 1, 2].map((i) => Math.round(document.getElementById('r' + i).scrollLeft)), document.getElementById('list').getAttribute('data-on')]);
    await copy.mouse.move(1010, 190); await sleep(900); const onArrow = await rows();   // on the arrow, inside the row, on no card
    await copy.mouse.move(460, 190); await sleep(900); const onCard = await rows();     // on the second card
    await copy.mouse.move(5, 700); await sleep(900); const away = await rows();
    await ctx.close();
    return { rec, onArrow, onCard, away };
  };
  const a = await run();
  assert.equal(a.onArrow[1], '1', 'pointing at the row shows its arrows in the copy: ' + JSON.stringify(a));
  assert.deepEqual(a.onArrow[0], [0, 0, 0], 'and leaves every card on its first picture: ' + JSON.stringify(a.onArrow));
  assert.ok(Math.abs(a.onCard[0][1] - 280) <= 4 && a.onCard[0][0] === 0 && a.onCard[0][2] === 0, 'pointing at a card slides that card: ' + JSON.stringify(a.onCard));
  assert.deepEqual(a.away[0], [0, 0, 0], 'and everything is back once the pointer has gone: ' + JSON.stringify(a.away));
  const b = await run('hoverInnerOwn');
  assert.ok(b.onArrow[0].some((x) => x > 4), 'the old record slides a card when the row is pointed at: ' + JSON.stringify(b.onArrow));
  delete process.env.PRESERVE_OFF;
  console.log('acts hover inner own: ok');
} finally { await browser.close(); }
