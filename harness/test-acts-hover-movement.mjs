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
  await ctx.close();

  // The same for a press that a second press undoes: a question whose answer a script slides open (it takes
  // "display: none" off and writes the answer's height frame by frame, then takes the height off again) opened at
  // once in the copy (60-site test, 2026-12-27). The opening is kept and plays in the copy. PRESERVE_OFF=pressMovement
  const QA = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}h4{margin:40px;padding:10px;background:#dde;cursor:pointer}p{margin:0 40px;height:160px;background:#cfc}</style></head><body>
<h4 id="q" class="ui-closed">+ A question</h4><p id="a" style="display: none;">The answer.</p><div style="height:900px">More of the page</div>
<script src="https://plugin.test/qa.js"></script></body></html>`;
  const QA_JS = `var q = document.getElementById('q'), a = document.getElementById('a'), raf = 0;
q.addEventListener('click', function () { cancelAnimationFrame(raf); var open = q.className === 'ui-closed'; q.className = open ? 'ui-open' : 'ui-closed';
  if (!open) { a.style.display = 'none'; a.style.height = ''; a.style.overflow = ''; return; }
  a.style.display = ''; a.style.overflow = 'hidden'; a.style.height = '1px'; var t0 = performance.now();
  (function step(now) { var k = Math.min(1, (now - t0) / 400); a.style.height = (160 * k).toFixed(2) + 'px'; if (k < 1) raf = requestAnimationFrame(step); else { a.style.height = ''; a.style.overflow = ''; } })(t0); });`;
  const qa = async () => {
    const c2 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c2.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: QA }));
    await c2.route('https://plugin.test/qa.js', (r) => r.fulfill({ contentType: 'text/javascript', body: QA_JS }));
    await c2.addInitScript(LISTEN_INIT);
    const pg = await c2.newPage(); await pg.goto('https://site.test/'); await sleep(500);
    const r = await recordInteractions(pg, 'desktop');
    return { c2, pg, r, data: JSON.parse(await pg.evaluate(() => (document.getElementById('preserve-acts-data') || {}).textContent || '[]')) };
  };
  const on = await qa();
  assert.equal(on.r.kept, 1, 'the press is recorded: ' + JSON.stringify(on.r));
  const pm = Object.values(on.data[0].ch).find((c) => c.m);
  assert.ok(pm && pm.m[1] && !pm.m[0], 'with its opening, and no closing: ' + JSON.stringify(on.data).slice(0, 400));
  assert.ok(pm.m[1].d > 250 && pm.m[1].d < 700 && pm.m[1].k.includes('height'), 'about 0.4 s of heights: ' + pm.m[1].d + ' ' + pm.m[1].k);
  assert.equal(await on.pg.evaluate(() => getComputedStyle(document.getElementById('a')).display), 'none', 'the page is left closed');
  const qh = (await on.pg.content()).replace(/<script src="https:\/\/plugin\.test\/qa\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const qc = await on.c2.newPage();
  await on.c2.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: qh }));
  await qc.goto('https://copy.test/'); await sleep(300);
  const AH = () => qc.evaluate(() => Math.round(document.getElementById('a').getBoundingClientRect().height));
  assert.equal(await AH(), 0, 'closed at rest in the copy');
  await qc.click('#q'); await sleep(130); const part = await AH();
  assert.ok(part > 5 && part < 150, 'part way open a moment after the press, not open at once: ' + part);
  await sleep(700); assert.equal(await AH(), 160, 'fully open once the movement is over');
  await qc.click('#q'); await sleep(300); assert.equal(await AH(), 0, 'a second press closes it');
  await on.c2.close();
  process.env.PRESERVE_OFF = 'pressMovement';
  const off = await qa(); delete process.env.PRESERVE_OFF;
  assert.ok(off.r.kept === 1 && !Object.values(off.data[0].ch).some((c) => c.m), 'with the rule off the press is kept without a movement');
  await off.c2.close();
  console.log('acts hover movement: ok');
} finally { await browser.close(); }
process.exit(0);
