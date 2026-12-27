// A row whose own code steps it along on a timer, with no arrows and no name that says it is a gallery: every 2 s each
// card is given the place and width of the one before it (Snøhetta's hero, custom-built held-back set, 2026-12-25:
// nine project cards in a plain box). It was never watched, and the copy's row stood still. Made-up page.
// Usage: node test-gallery-self-row.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
process.env.PRESERVE_PLATFORM ||= 'custom';
const { recordGalleries, SELF_ROWS_ARM } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const px = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="${c}"/></svg>`);
const html = `<!doctype html><body style="margin:0"><main><div class="pt-24"><div class="flex w-full" style="position:relative;height:220px">
${['#c33', '#3c3', '#33c', '#cc3'].map((c, j) => `<div class="w-4 flex-none" style="position:absolute;top:0;left:${j * 25}%;width:${j === 1 ? 30 : 20}%"><img src="${px(c)}" style="width:100%;height:200px;display:block"></div>`).join('')}
</div></div></main>
<script id="owner">(function(){var c=[].slice.call(document.querySelectorAll('.w-4')),L=[0,25,50,75],W=[20,30,20,20],k=0;
function put(t){c.forEach(function(e,j){var a=(j-k+4)%4,b=(j-k+3)%4;e.style.left=(L[a]+(L[b]-L[a])*t)+'%';e.style.width=(W[a]+(W[b]-W[a])*t)+'%'})}
setInterval(function(){var t0=performance.now();(function f(){var t=Math.min(1,(performance.now()-t0)/300);put(t);if(t<1)requestAnimationFrame(f);else k=(k+1)%4})()},2000)})();</script></body>`;

const off = (process.env.PRESERVE_OFF || '').split(',').includes('selfSteppingRows');
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 500 } });
  await page.setContent(html); await page.evaluate(SELF_ROWS_ARM);
  await page.mouse.move(0, 0); await page.waitForTimeout(7500);
  const out = await recordGalleries(page, { watchMs: 5000, maxSteps: 10, maxMs: 30000 });
  const r = Array.isArray(out) ? out.find((x) => x.id !== undefined) : null;
  if (off) { assert.ok(!r, 'switched off: the row is not watched: ' + JSON.stringify(out)); console.log('gallery self row: off'); process.exit(0); }
  assert.ok(r, 'the row is found and recorded: ' + JSON.stringify(out));
  assert.equal(r.how, 'timer', 'as playing by itself: ' + JSON.stringify(r));
  assert.equal(r.steps, 4, 'all four places: ' + JSON.stringify(r));
  assert.ok(Math.abs(r.auto - 2000) <= 250, 'every 2 s: ' + JSON.stringify(r));

  // The copy: the owner's script gone, our player in its place. The row moves on by itself.
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const copy = await browser.newPage({ viewport: { width: 1000, height: 500 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', GALLERY_SCRIPT + '</body>'));
  const at = () => copy.evaluate(() => [...document.querySelectorAll('.w-4')].map((e) => Math.round(e.getBoundingClientRect().left)).join(' '));
  await copy.waitForTimeout(300); const a = await at();
  // It glides there, as the site's did, rather than jumping: on the way a card stands between its two places.
  // One step, watched from just before it begins until it has ended.
  let b = a; for (let t = 0; t < 120 && b === a; t++) { await copy.waitForTimeout(25); b = await at(); }
  const seen = [0, 1, 2, 3].map(() => []); b.split(' ').forEach((x, j) => seen[j].push(+x));
  for (let t = 0; t < 30; t++) { await copy.waitForTimeout(30); (await at()).split(' ').forEach((x, j) => seen[j].push(+x)); }
  b = await at();
  assert.notEqual(b, a, 'the copy\'s row has stepped along: ' + a + ' -> ' + b);
  const A = a.split(' ').map(Number), Bn = b.split(' ').map(Number), d = A.map((x, j) => Bn[j] - x), sg = Math.sign(d.reduce((m, x) => m + Math.sign(x), 0));
  const back = d.findIndex((x) => Math.sign(x) !== sg), on = seen.find((_, j) => j !== back);
  assert.ok(new Set(on).size >= 3, 'and glided on its way: ' + on.join(', '));
  // The card that comes round from one end to the other jumps there, as the site's does out of view.
  assert.ok(back >= 0 && seen[back].every((x) => Math.abs(x - A[back]) <= 5 || Math.abs(x - Bn[back]) <= 5), 'the card coming round jumps, not sweeping across: ' + seen[back].join(', '));
  console.log('gallery self row: ok', a, '->', b, 'via', new Set(on).size);
} finally { await browser.close(); }
process.exit(0);
