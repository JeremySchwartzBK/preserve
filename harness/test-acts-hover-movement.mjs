// A hover a script plays by writing styles frame by frame (an arrow that glides across a card over half a second)
// snapped to its end in the copy: only where it ended was recorded. The frames the page wrote are now kept with their
// times, arriving and leaving, and the copy plays through them (Fondation Rilke's card arrows, 2026-12-12).
// No platform set: this is general. Usage: node test-acts-hover-movement.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.card{position:relative;width:400px;height:200px;margin:40px;background:#dde}.arrow{position:absolute;left:20px;top:80px;width:40px;height:40px;background:#c22}</style></head><body>
<div class="card" id="card"><div class="arrow" id="arrow"></div>Card</div>
<script>
var a = document.getElementById('arrow'), c = document.getElementById('card'), x = 0, to = 0, raf = 0, T = 500, t0 = 0, from = 0;
function ease(p) { return 1 - Math.pow(1 - p, 3); }
function step(now) { var p = Math.min(1, (now - t0) / T); x = from + (to - from) * ease(p); a.style.transform = 'translate(' + x.toFixed(2) + 'px, 0px)'; a.style.opacity = String(1 - 0.5 * x / 300); if (p < 1) raf = requestAnimationFrame(step); }
function go(v) { cancelAnimationFrame(raf); from = x; to = v; t0 = performance.now(); raf = requestAnimationFrame(step); }
c.addEventListener('mouseenter', function () { go(300); });
c.addEventListener('mouseleave', function () { go(0); });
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
  const ch = Object.values(data[0].ch).find((c) => c.m);
  assert.ok(ch, 'the movement is kept with the state: ' + JSON.stringify(data).slice(0, 400));
  for (const [i, name] of [[1, 'arriving'], [0, 'leaving']]) {
    const m = ch.m[i]; assert.ok(m, name + ' movement recorded');
    assert.ok(m.d > 350 && m.d < 750, name + ' lasts about half a second: ' + m.d);
    assert.ok(m.f.length >= 8 && m.f.length <= 24, name + ' frames: ' + m.f.length);
    assert.ok(m.k.includes('transform') && m.k.includes('opacity'), name + ' properties: ' + m.k);
  }
  // The copy: the page as saved, the site's script gone, our stand-in in its place.
  const html = (await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await ctx.newPage();
  await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await copy.goto('https://copy.test/'); await sleep(300);
  const X = () => copy.evaluate(() => new DOMMatrix(getComputedStyle(document.getElementById('arrow')).transform).m41);
  assert.equal(Math.round(await X()), 0, 'at rest the arrow is where it started');
  await copy.mouse.move(200, 140, { steps: 2 });
  await sleep(120); const mid = await X();
  assert.ok(mid > 15 && mid < 285, 'part way across a moment after the pointer arrives, not at the end at once: ' + mid);
  await sleep(700); assert.equal(Math.round(await X()), 300, 'at its end once the movement is over');
  await copy.mouse.move(900, 600, { steps: 2 });
  await sleep(250); const back = await X();
  assert.ok(back > 15 && back < 285, 'part way back a moment after the pointer leaves: ' + back);
  await sleep(700); assert.equal(Math.round(await X()), 0, 'back where it started');
  console.log('acts hover movement: ok');
} finally { await browser.close(); }
process.exit(0);
