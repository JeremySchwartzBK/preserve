// A wide block that swings with the pointer while the pointer is over it, eased by the site's own code over most of
// a second (a template's picture block, Jeremy's review of spot check 4, 2026-12-24, gap row 291). Three things kept
// it out of the copy: it was still gliding back to rest when the next screen was looked at, so it counted as moving
// by itself; the rings of spots round its middle stopped inside it; and each spot was read a quarter of the way
// there. pointerFields() now lets the page settle, asks a wide part out past its corners, and times how fast the
// part closes on its place. The copy's block then sits where the live one does, and eases at the same pace.
// Usage: node test-pointer-fields-wide.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { pointerFields, POINTER_FIELD_SCRIPT } from './pointer-fields.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0}
#blk{position:absolute;left:300px;top:200px;width:600px;height:400px;background:#a63;transform:translate(var(--x),var(--y)) scale(var(--s))}</style></head>
<body><div style="height:2600px;position:relative"><div id="blk" style="--x:0px;--y:0px;--s:1"></div></div>
<script>
(function () { var b = document.getElementById('blk'), cur = [0, 0, 1], goal = [0, 0, 1], raf = 0;
  function step() { raf = 0; var more = false; for (var i = 0; i < 3; i++) { var d = goal[i] - cur[i]; if (Math.abs(d) < 0.0005) cur[i] = goal[i]; else { cur[i] += d * 0.07; more = true; } }
    b.style.setProperty('--x', cur[0].toFixed(3) + 'px'); b.style.setProperty('--y', cur[1].toFixed(3) + 'px'); b.style.setProperty('--s', cur[2].toFixed(4)); if (more) raf = requestAnimationFrame(step); }
  addEventListener('mousemove', function (e) { var x = e.clientX + scrollX - 600, y = e.clientY + scrollY - 400, inside = Math.abs(x) < 300 && Math.abs(y) < 200;
    goal = inside ? [x * 0.3, y * 0.3, 0.85] : [0, 0, 1]; if (!raf) raf = requestAnimationFrame(step); }); })();
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (q) => q.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const r = await pointerFields(page);
  assert.equal(r.kept, 1, 'the block is kept: ' + JSON.stringify(r));
  const p = r.parts[0];
  assert.ok(p.eased && p.tau > 130 && p.tau < 400, 'eased by the site, at about a quarter of a second: ' + JSON.stringify(p));
  assert.ok(p.reach >= 355, 'asked out past its corners: ' + JSON.stringify(p));
  const html = await page.evaluate(() => { document.querySelectorAll('script:not([id^="preserve-"])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
  await ctx.route('https://copy.test/**', (q) => q.fulfill({ contentType: 'text/html', body: html.replace('</body>', POINTER_FIELD_SCRIPT + '</body>') }));
  const copy = await ctx.newPage(); await copy.goto('https://copy.test/');
  const read = (pg) => pg.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.getElementById('blk')).transform); return [m.e, m.f, Math.hypot(m.a, m.b)]; });
  const at = async (pg, x, y, wait) => { await pg.bringToFront(); await pg.mouse.move(x, y, { steps: 2 }); await sleep(wait); return read(pg); };
  await page.evaluate(() => scrollTo(0, 0));
  let moved = 0;
  for (const [x, y] of [[600, 400], [700, 450], [820, 400], [420, 300], [600, 560], [850, 560], [380, 240], [1000, 400], [600, 700], [100, 100]]) {
    const a = await at(page, x, y, 1500), b = await at(copy, x, y, 1500), size = Math.hypot(a[0], a[1]);
    if (size > 10) moved++;
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= 4 + size * 0.12 && Math.abs(a[2] - b[2]) <= 0.03, `pointer at ${x},${y}: the block sits as on the live page (live ${a.map((v) => v.toFixed(2))}, copy ${b.map((v) => v.toFixed(2))})`);
  }
  assert.ok(moved >= 5, 'the spots tried do move the block: ' + moved);
  // The pace: a third of a second after the pointer jumps, the copy's block is about as far along as the live one.
  await at(page, 100, 100, 1500); await at(copy, 100, 100, 1500);
  const pa = await at(page, 860, 400, 330), pb = await at(copy, 860, 400, 330);
  assert.ok(pa[0] > 30 && pa[0] < 75 && Math.abs(pa[0] - pb[0]) < 16, `part of the way there on both after a third of a second (live ${pa[0].toFixed(1)}, copy ${pb[0].toFixed(1)}, of 78)`);
  // Without the settling wait the block is taken for one that moves by itself and is never looked at.
  process.env.PRESERVE_OFF = 'pointerSettle';
  const page2 = await ctx.newPage(); await page2.goto('https://site.test/');
  const r2 = await pointerFields(page2);
  assert.equal(r2.seen, 0, 'switched off, the block is ruled out as before: ' + JSON.stringify(r2));
  delete process.env.PRESERVE_OFF;
  // Without the wider rings it reads as following the pointer from afar and is left.
  process.env.PRESERVE_OFF = 'pointerWideParts';
  const page3 = await ctx.newPage(); await page3.goto('https://site.test/');
  const r3 = await pointerFields(page3);
  assert.equal(r3.kept, 0, 'switched off, the block is left as before: ' + JSON.stringify(r3));
  delete process.env.PRESERVE_OFF;
  console.log('pointer fields wide: ok', JSON.stringify(r.parts));
} finally { await browser.close(); }
