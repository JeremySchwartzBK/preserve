// Pointing at a product card slides its row of pictures along to the second one, by scrolling the row inside itself,
// and back when the pointer leaves (a theme's card whose pictures sit side by side in a row that snaps; Vino Disco,
// Shopify round 4, 2026-12-22). A scroll position is not an attribute, so the hover's record held only the marks the
// theme sets beside it and the copy's card stayed on its first picture. Where the pointer leaves a box scrolled is
// now kept with the hover and played in the copy. Usage: node test-acts-hover-scrolls.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.card{position:relative;width:300px;margin:40px}.row{display:flex;overflow-x:scroll;scroll-snap-type:x mandatory;scrollbar-width:none;width:300px;height:300px}
.pic{flex:none;width:300px;height:300px;scroll-snap-align:start}.pic[aria-hidden=true]{opacity:.99}</style></head><body>
<div class="card" id="card"><div class="row" id="row"><div class="pic" id="p0" aria-hidden="false" style="background:#c33"></div><div class="pic" id="p1" aria-hidden="true" style="background:#36c"></div><div class="pic" id="p2" aria-hidden="true" style="background:#3a6"></div></div><p>The Signature Set</p></div>
${'<p>More of the page under the card.</p>'.repeat(12)}
<script>
var c = document.getElementById('card'), r = document.getElementById('row');
function show(i) { r.scrollTo({ left: 300 * i, behavior: 'smooth' }); [0, 1, 2].forEach(function (k) { document.getElementById('p' + k).setAttribute('aria-hidden', k === i ? 'false' : 'true'); }); }
c.addEventListener('mouseenter', function () { show(1); });
c.addEventListener('mouseleave', function () { show(0); });
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  assert.equal(rec.kept, 1, 'the hover is recorded: ' + JSON.stringify(rec));
  const data = JSON.parse(await page.evaluate(() => document.getElementById('preserve-acts-data').textContent));
  const x = Object.values(data[0].ch).map((c) => c.x).find(Boolean);
  assert.ok(x && x[0] === 0 && Math.abs(x[2] - 300) <= 4, 'where the row is left scrolled is kept with the hover: ' + JSON.stringify(data).slice(0, 400));
  // The copy: the page as saved, the site's script gone, our stand-in in its place.
  const html = (await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await ctx.newPage();
  await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await copy.goto('https://copy.test/'); await sleep(300);
  const L = () => copy.evaluate(() => Math.round(document.getElementById('row').scrollLeft));
  assert.equal(await L(), 0, 'at rest the copy shows the first picture');
  await copy.mouse.move(190, 190, { steps: 3 }); await sleep(1200);
  assert.ok(Math.abs((await L()) - 300) <= 4, 'pointed at, the row slides to the second picture: ' + (await L()));
  await copy.mouse.move(900, 600, { steps: 3 }); await sleep(1200);
  assert.equal(await L(), 0, 'and back when the pointer leaves');
  console.log('acts hover scrolls: ok');
} finally { await browser.close(); }
