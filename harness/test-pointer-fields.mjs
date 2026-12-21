// Parts that lean away from the pointer as it comes near (flora.ai's app icons, 2026-12-14): the site's script
// writes two values on each that its style reads; without the script the copy's icons sat still. pointerFields()
// (pointer-fields.mjs) reads each part's look with the pointer at rings of spots around it; our stand-in gives the
// part the look for wherever the pointer is. A plain hover effect is not one of these.
// Usage: node test-pointer-fields.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { pointerFields, POINTER_FIELD_SCRIPT } from './pointer-fields.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0}
.b{position:absolute;width:60px;height:60px;border-radius:30px;background:#36c;transform:translate(var(--nx),var(--ny));transition:transform .3s}
#card{position:absolute;left:900px;top:500px;width:120px;height:80px;background:#999}</style></head><body><div style="height:1800px;position:relative">
<span class="b" id="b0" style="left:300px;top:300px;--nx:0px;--ny:0px"></span><span class="b" id="b1" style="left:600px;top:420px;--nx:0px;--ny:0px"></span><div id="card"></div></div>
<script>
addEventListener('mousemove', function (e) { [].forEach.call(document.querySelectorAll('.b'), function (b) {
  var cx = b.offsetLeft + 30, cy = b.offsetTop + 30, dx = cx - (e.clientX + scrollX), dy = cy - (e.clientY + scrollY), d = Math.sqrt(dx * dx + dy * dy), R = 150, k = d < R && d > 0 ? 16 * (1 - d / R) / d : 0;
  b.style.setProperty('--nx', (dx * k).toFixed(3) + 'px'); b.style.setProperty('--ny', (dy * k).toFixed(3) + 'px'); }); });
var c = document.getElementById('card'); c.addEventListener('mouseenter', function () { c.style.transform = 'scale(1.1)'; c.style.opacity = '0.8'; c.className = 'on'; }); c.addEventListener('mouseleave', function () { c.style.transform = ''; c.style.opacity = ''; c.className = ''; });
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (q) => q.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const r = await pointerFields(page);
  assert.equal(r.kept, 2, JSON.stringify(r));
  assert.ok(r.parts.every((p) => p.props.join() === 'transform' && p.reach >= 135 && p.reach <= 225 && !p.eased), 'two parts, moved by their transform, out to about 150: ' + JSON.stringify(r.parts));
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-preserve-pf],#preserve-pf-hold').length), 0, 'our marks are gone');
  assert.equal(await page.evaluate(() => document.getElementById('b0').style.getPropertyValue('--nx')), '0.000px', 'left at rest');
  // The page as saved: the site's own code gone, ours in.
  const html = await page.evaluate(() => { document.querySelectorAll('script:not([id^="preserve-"])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
  await ctx.route('https://copy.test/**', (q) => q.fulfill({ contentType: 'text/html', body: html.replace('</body>', POINTER_FIELD_SCRIPT + '</body>') }));
  const copy = await ctx.newPage(); await copy.goto('https://copy.test/');
  const shift = async (pg, x, y) => { await pg.bringToFront(); await pg.mouse.move(x, y, { steps: 2 }); await sleep(450); return pg.evaluate(() => ['b0', 'b1'].map((i) => { const m = new DOMMatrix(getComputedStyle(document.getElementById(i)).transform); return [m.e, m.f]; })); };
  await page.evaluate(() => scrollTo(0, 0));
  let moved = 0;
  for (const [x, y] of [[350, 345], [300, 330], [395, 300], [330, 420], [250, 250], [655, 470], [600, 380], [700, 520], [480, 400], [900, 100], [333, 333]]) {
    const a = await shift(page, x, y), b = await shift(copy, x, y);
    for (const i of [0, 1]) { const d = Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]), size = Math.hypot(a[i][0], a[i][1]); if (size > 3) moved++; assert.ok(d <= 1.2 + size * 0.12, `pointer at ${x},${y}: part ${i} sits as on the live page (live ${a[i].map((v) => v.toFixed(1))}, copy ${b[i].map((v) => v.toFixed(1))})`); }
  }
  assert.ok(moved >= 8, 'the spots tried do move the parts: ' + moved);
  // Scrolled: the pointer's place on the page is what counts.
  await copy.evaluate(() => scrollTo(0, 200)); await page.evaluate(() => scrollTo(0, 200));
  const a = await shift(page, 350, 145), b = await shift(copy, 350, 145);
  assert.ok(Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) < 2 && Math.hypot(a[0][0], a[0][1]) > 4, 'scrolled: ' + JSON.stringify([a, b]));
  // The pointer gone: back at rest, given back to the stylesheet.
  await copy.mouse.move(1100, 700); await sleep(500);
  assert.equal(await copy.evaluate(() => document.getElementById('b0').style.getPropertyValue('transform')), '', 'given back at rest');
  // Held still for our own tools.
  const still = await ctx.newPage(); await still.addInitScript(() => { window.__pvStill = true; }); await still.goto('https://copy.test/');
  assert.deepEqual((await shift(still, 350, 345))[0], [0, 0], 'held still');
  console.log('pointer fields: ok', JSON.stringify(r.parts), JSON.stringify(r.left));
} finally { await browser.close(); }
process.exit(0);
