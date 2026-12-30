// Slideshow dots written as buttons of one class, the one that is "on" said only in words for screen readers
// (aria-current="true"): Opro Mouthguards' hero dots ("Load slide 1 of 2"). The dot of the slide that shows changed
// nothing when pressed, so it was left out, and in the copy nothing brought the first slide back (Shopify held-back
// stores, 2026-12-22). One member alone carrying aria-current, aria-selected or aria-pressed makes them a set.
// And dots under a strip of photos that is a plain scrolling box: the press scrolls the strip, which no attribute
// records, so in the copy the dot lit up and the photo stayed (SoccerMaxx, 2026-12-29; PRESERVE_OFF=pressStrips).
// Usage: node test-acts-set-said.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:120px;background:#eee}
.tabs ul{display:flex;gap:10px;padding:10px;margin:0;list-style:none} .tabs button{padding:12px 20px;border:0;background:#ccc} .tabs button[aria-current="true"]{background:#f80}
.tabs article{display:none;height:260px;padding:20px} .tabs article.active{display:block}
#p0{background:#cde} #p1{background:#dec} #p2{background:#ecd} .rest{height:700px}
</style></head><body>
<div class="top">Top</div>
<div class="tabs" id="tabs"><ul><li><button type="button" class="tab js-tab" aria-current="true" data-i="0">One</button></li><li><button type="button" class="tab js-tab" data-i="1">Two</button></li><li><button type="button" class="tab js-tab" data-i="2">Three</button></li></ul>
<article id="p0" class="active">Panel one</article><article id="p1">Panel two</article><article id="p2">Panel three</article></div>
<div class="rest"><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p><p><span>More</span> <b>of</b> <i>the</i> page</p></div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
const box = document.getElementById('tabs');
box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => pick(+b.dataset.i)));
function pick(i) { box.querySelectorAll('button').forEach((b, j) => j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); box.querySelectorAll('article').forEach((a, j) => a.classList.toggle('active', j === i)); box.style.setProperty('--at', i); }
`;

const STRIP = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>
body{margin:0;font:16px sans-serif} .top{height:120px;background:#eee} #row{display:flex;gap:0;overflow-x:auto;scroll-snap-type:x mandatory;height:220px} #row div{flex:0 0 100%;scroll-snap-align:start}
.dots{display:flex;gap:10px;padding:10px} .dots button{width:40px;height:40px;border:0;background:#ccc} .dots button[aria-current="true"]{background:#f80} .rest{height:900px}
</style></head><body><div class="top">Top</div>
<div class="media"><div id="row"><div style="background:#cde">1</div><div style="background:#dec">2</div><div style="background:#ecd">3</div></div>
<div class="dots"><button type="button" class="dot js-dot" aria-label="Photo 1" aria-current="true" data-i="0"></button><button type="button" class="dot js-dot" aria-label="Photo 2" data-i="1"></button><button type="button" class="dot js-dot" aria-label="Photo 3" data-i="2"></button></div></div>
<div class="rest"><p>More of the page</p></div><script src="https://plugin.test/s.js"></script></body></html>`;
const STRIP_PLUGIN = `const row = document.getElementById('row'), dots = [...document.querySelectorAll('.dot')];
dots.forEach((d, i) => d.addEventListener('click', () => { row.scrollTo({ left: i * row.clientWidth, behavior: 'smooth' }); dots.forEach((x, j) => j === i ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current')); }));`;

const browser = await launch();
async function strip() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: STRIP }));
  await ctx.route('https://plugin.test/s.js', (r) => r.fulfill({ contentType: 'text/javascript', body: STRIP_PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'mobile');
  assert.equal(rec.kept, 2, 'two dots are kept: ' + JSON.stringify(rec));
  assert.equal(await page.evaluate(() => document.getElementById('row').scrollLeft), 0, 'the strip is left where it was');
  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/plugin\.test\/s\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const moves = !/pressStrips/.test(process.env.PRESERVE_OFF || '');
  for (const width of [390, 430]) { // a wider phone has wider photos
    const copy = await (await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true })).newPage();
    await copy.setContent(html);
    for (const i of [1, 2, 0, 2, 1]) {
      await copy.tap(`button[data-i="${i}"]`); await sleep(900);
      const at = await copy.evaluate(() => { const r = document.getElementById('row'); return Math.round(r.scrollLeft / r.clientWidth * 100) / 100; });
      assert.equal(at, moves ? i : 0, `photo ${i + 1} shows at ${width} wide`);
    }
  }
}
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop');
  assert.equal(rec.candidates, 3, 'the three buttons are tried: ' + JSON.stringify(rec));
  assert.equal(rec.kept, 2, JSON.stringify(rec));
  assert.ok(rec.states.every((s) => s.u.set != null && s.u.rest != null), 'each is one of a set: ' + JSON.stringify(rec.states));
  assert.equal(await page.evaluate(() => document.querySelector('article.active').id), 'p0', 'the page is left as it was');
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-preserve-grp]').length), 0, 'no working marks left');

  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await copy.setContent(html);
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('article')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.id).join(',') + '/' + [...document.querySelectorAll('.tabs button')].filter((b) => getComputedStyle(b).backgroundColor === 'rgb(255, 136, 0)').map((b) => b.textContent).join(','));
  assert.equal(await shown(), 'p0/One', 'at rest');
  await copy.click('button[data-i="1"]'); await sleep(80); assert.equal(await shown(), 'p1/Two', 'the second tab shows its panel');
  await copy.click('button[data-i="1"]'); await sleep(80); assert.equal(await shown(), 'p1/Two', 'a second press leaves it showing');
  await copy.click('button[data-i="2"]'); await sleep(80); assert.equal(await shown(), 'p2/Three', 'the third puts the second away');
  await copy.keyboard.press('Escape'); await copy.mouse.click(600, 700); await sleep(80); assert.equal(await shown(), 'p2/Three', 'Escape or a press elsewhere changes nothing');
  await copy.click('button[data-i="0"]'); await sleep(80); assert.equal(await shown(), 'p0/One', 'the first tab brings the page back to how it was saved');
  await copy.click('button[data-i="2"]'); await sleep(80); assert.equal(await shown(), 'p2/Three');
  await strip();
  console.log('acts set said: ok', JSON.stringify(rec.skipped));
} finally { await browser.close(); }
