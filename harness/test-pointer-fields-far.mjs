// A picture that drifts toward the pointer from far off, eased by the site's own code (three on one template, Jeremy's
// review of spot check 4, gap row 295). With the pointer parked in the window's corner it is not at rest, so its rest
// and its middle were read wrong and no ring of spots found it calm: it was left out, "follows the pointer from
// afar". pointerFields() now reads such a part's rest with the page scrolled far from the pointer and takes its spots
// out to the window's edges (PRESERVE_OFF=pointerFarParts). The copy's picture then sits where the live one does.
// Usage: node test-pointer-fields-far.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { pointerFields, POINTER_FIELD_SCRIPT } from './pointer-fields.mjs';

// The picture's middle is at 400,2300 on the page. It leans toward the pointer by a share of the way that falls off
// with distance and is nothing from 1000 px on.
const SITE = `<!doctype html><html><head><style>body{margin:0}
#pic{position:absolute;left:300px;top:2150px;width:200px;height:300px;background:#375;transform:translate(var(--x),var(--y))}</style></head>
<body><div style="height:5200px;position:relative"><div id="pic" style="--x:0px;--y:0px"></div></div>
<script>
(function () { var b = document.getElementById('pic'), cur = [0, 0], goal = [0, 0], raf = 0;
  function step() { raf = 0; var more = false; for (var i = 0; i < 2; i++) { var d = goal[i] - cur[i]; if (Math.abs(d) < 0.0005) cur[i] = goal[i]; else { cur[i] += d * 0.07; more = true; } }
    b.style.setProperty('--x', cur[0].toFixed(3) + 'px'); b.style.setProperty('--y', cur[1].toFixed(3) + 'px'); if (more) raf = requestAnimationFrame(step); }
  addEventListener('mousemove', function (e) { var x = e.clientX + scrollX - 400, y = e.clientY + scrollY - 2300, r = Math.sqrt(x * x + y * y), k = r >= 1000 ? 0 : 0.22 * (1 - r / 1000);
    goal = [x * k, y * k]; if (!raf) raf = requestAnimationFrame(step); }); })();
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://site.test/**', (q) => q.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const r = await pointerFields(page);
  assert.equal(r.kept, 1, 'the picture is kept: ' + JSON.stringify(r));
  const p = r.parts[0];
  assert.ok(p.far && p.reach >= 900, 'read as answering from far off, out to the window\'s edges: ' + JSON.stringify(p));
  const saved = await page.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.getElementById('pic')).transform); return [m.e, m.f]; });
  assert.ok(Math.hypot(saved[0], saved[1]) < 0.5, 'the page is saved with the picture at rest: ' + saved);
  const html = await page.evaluate(() => { document.querySelectorAll('script:not([id^="preserve-"])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
  await ctx.route('https://copy.test/**', (q) => q.fulfill({ contentType: 'text/html', body: html.replace('</body>', POINTER_FIELD_SCRIPT + '</body>') }));
  const copy = await ctx.newPage(); await copy.goto('https://copy.test/');
  const read = (pg) => pg.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.getElementById('pic')).transform); return [m.e, m.f]; });
  const at = async (pg, x, y, wait) => { await pg.bringToFront(); await pg.mouse.move(x, y, { steps: 2 }); await sleep(wait); return read(pg); };
  for (const pg of [page, copy]) await pg.evaluate(() => scrollTo(0, 1850));
  await sleep(300);
  let moved = 0;
  // (the picture's middle is at 400,450 in the window)
  for (const [x, y] of [[400, 450], [520, 450], [800, 300], [1100, 700], [1400, 450], [60, 60], [400, 880], [900, 880], [700, 450], [1250, 120]]) {
    const a = await at(page, x, y, 1500), b = await at(copy, x, y, 1500), size = Math.hypot(a[0], a[1]);
    if (size > 10) moved++;
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= 5 + size * 0.15, `pointer at ${x},${y}: the picture sits as on the live page (live ${a.map((v) => v.toFixed(2))}, copy ${b.map((v) => v.toFixed(2))})`);
  }
  assert.ok(moved >= 6, 'the spots tried do move the picture: ' + moved);
  // Switched off, it is left out as before.
  process.env.PRESERVE_OFF = 'pointerFarParts';
  const page2 = await ctx.newPage(); await page2.goto('https://site.test/');
  const r2 = await pointerFields(page2);
  assert.equal(r2.kept, 0, 'switched off, the picture is left out: ' + JSON.stringify(r2));
  delete process.env.PRESERVE_OFF;
  console.log('pointer fields, far: ok');
} finally { await browser.close(); }
process.exit(0);
