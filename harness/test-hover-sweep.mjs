// A hover effect set by code that listens on the whole page is found and kept. A site builder's "interactions" put
// one listener on the document and restyle the part under the pointer with inline styles: nothing on a card says it
// answers the pointer, so none was tried and zalcore.com's figure cards stayed white in the copy where the live
// ones turn purple (Webflow baseline, 2026-12-21). The pointer is taken over the page first and what script then
// restyles becomes a hover candidate. A part that follows the pointer everywhere is not one, and with
// PRESERVE_OFF=hoverSweep nothing is swept. Usage: node test-hover-sweep.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'webflow';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

let SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.row{display:flex;gap:40px;padding:120px 60px}.card{width:260px;height:200px;background:#fff;border:1px solid #999}.plain{width:260px;height:200px;background:#eee}
#dot{position:fixed;left:0;top:0;width:12px;height:12px;border-radius:6px;background:#c00;pointer-events:none}
</style></head><body>
<div class="row"><div class="card" id="c1"><p>95%</p></div><div class="card" id="c2"><p>11</p></div><div class="plain" id="p1">Plain</div></div><div id="dot"></div>
<script>
document.addEventListener('mouseover', function (e) { var c = e.target.closest && e.target.closest('.card'); if (c) { c.style.backgroundColor = 'rgb(90, 30, 160)'; c.firstElementChild.style.color = '#fff'; } });
document.addEventListener('mouseout', function (e) { var c = e.target.closest && e.target.closest('.card'); if (c && !c.contains(e.relatedTarget)) { c.style.backgroundColor = ''; c.firstElementChild.style.color = ''; } });
document.addEventListener('mousemove', function (e) { document.getElementById('dot').style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; });
</script></body></html>`;

const browser = await launch();
try {
  const run = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    const got = await page.evaluate(() => Object.fromEntries(['c1', 'c2', 'p1', 'dot'].map((id) => [id, document.getElementById(id).hasAttribute('data-pv-at')])));
    got.rest = await page.evaluate(() => document.getElementById('c1').style.backgroundColor + document.getElementById('c2').style.backgroundColor);
    await ctx.close();
    return [got, rec];
  };
  const [got, rec] = await run();
  assert.ok(got.c1 && got.c2, 'both cards keep their hover effect: ' + JSON.stringify(rec));
  assert.equal(rec.desktop ? rec.desktop.candidates : rec.candidates, 2, 'a part with no effect, and one that follows the pointer, are not tried: ' + JSON.stringify(rec));
  assert.equal(got.p1, false, 'the plain part has no hover state');
  assert.equal(got.rest, '', 'the cards are left as they were');
  // Which card the pointer is over worked out from its every move, with nothing listening for it to arrive (2026-12-29).
  const whole = SITE;
  SITE = SITE.replace(/document\.addEventListener\('mouseover'[\s\S]*?document\.addEventListener\('mousemove', function \(e\) \{/, `document.addEventListener('mousemove', function (e) { document.querySelectorAll('.card').forEach(function (c) { var r = c.getBoundingClientRect(), on = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; c.style.backgroundColor = on ? 'rgb(90, 30, 160)' : ''; });`);
  assert.notEqual(SITE, whole);
  const [moves] = await run();
  assert.ok(moves.c1 && moves.c2 && !moves.p1, 'cards lit from the pointer\u2019s moves keep their hover effect: ' + JSON.stringify(moves));
  // The same with the first card filling half the window, and the page answering a moment late.
  const lit = SITE;
  SITE = SITE.replace('</style>', '#c1{width:820px;height:560px}</style>').replace("document.addEventListener('mousemove', function (e) {", "document.addEventListener('mousemove', function (e) { setTimeout(function () {").replace(/(c\.style\.backgroundColor = o[^}]*\}\);)/, '$1 }, 130);');
  assert.notEqual(SITE, lit);
  const [large] = await run();
  assert.ok(large.c1 && large.c2 && !large.p1, 'a large card, answered late, keeps its hover effect: ' + JSON.stringify(large));
  SITE = lit;
  process.env.PRESERVE_OFF = 'sweepOnMoves';
  const [movesOff] = await run();
  assert.equal(movesOff.c1 || movesOff.c2, false, 'switched off, they are not found');
  SITE = whole;
  process.env.PRESERVE_OFF = 'hoverSweep';
  const [off] = await run();
  assert.equal(off.c1 || off.c2, false, 'switched off, nothing is swept');
  console.log('hover sweep: ok');
} finally { await browser.close(); }
process.exit(0);
