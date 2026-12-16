// A figure the live page counts up when its section comes into view (0 to 724 over a couple of seconds) simply stood
// at its end value in the copy when the code that counts it is not kept (Jubilee Housing's four figures, drawn by an
// add-on; gap row 221). The capture now keeps what each all-number element went through, marks the ones that counted
// (start text, time, pace), and the copy counts them again with our own code, written the way the end value is written.
// No platform set: this is general. Usage: node test-count-up.mjs
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { launch, sleep } from './lib.mjs';
const { COUNT_INIT, noteCountUps } = await import('./capture.mjs');
const { countUps } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.sp{height:1500px}.row{display:flex;gap:60px;padding:60px}h2{font-size:60px;margin:0}</style></head><body>
<div class="sp">Top <span id="year">2026</span> <span id="clock">10</span></div>
<div class="row"><h2 id="a"><span class="n" data-to="724" data-dec="0" data-suf="">724</span></h2><h2>$<span class="n" id="b" data-to="4.3" data-dec="1" data-suf="M">4.3M</span></h2><h2 id="c"><span class="n" data-to="12500" data-dec="0" data-suf="" data-grp="1">12,500</span></h2><h2 id="still">58</h2></div>
<div class="sp">Bottom</div>
<script>
// The site's own counter: nought at load, counts when in view, easing out.
document.querySelectorAll('.n').forEach(function (e) {
  var to = +e.dataset.to, dec = +e.dataset.dec, suf = e.dataset.suf, grp = e.dataset.grp;
  function w(v) { var s = v.toFixed(dec); if (grp) s = s.replace(/\\B(?=(\\d{3})+$)/g, ','); e.textContent = s + suf; }
  w(0);
  new IntersectionObserver(function (es, io) { if (!es[0].isIntersecting) return; io.disconnect(); var t0 = performance.now();
    var first = 1; (function step(now) { var f = first ? -0.000002 : Math.min(1, (now - t0) / 1600); first = 0; /* a frame's time can be before the clock's: a hair under nought, written "-0" */ w(to * (1 - Math.pow(1 - f, 3))); if (f < 1) requestAnimationFrame(step); })(t0); }).observe(e);
});
// Not a counter: a figure that flips between two values now and then.
var k = 10; setInterval(function () { document.getElementById('clock').textContent = String(k = k === 10 ? 11 : 10); }, 700);
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(COUNT_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(600);
  await page.evaluate(() => scrollTo(0, 1100)); await sleep(2600);
  const n = await page.evaluate(noteCountUps);
  const marks = await page.evaluate(() => Object.fromEntries(['a', 'b', 'c'].map((id) => { const e = document.getElementById(id), m = e.closest('[data-pv-count]') || e.querySelector('[data-pv-count]'); return [id, m ? JSON.parse(m.getAttribute('data-pv-count')) : null]; })));
  assert.equal(n, 3, 'the three figures that counted are marked, not the year, the still figure or the flipping one: ' + JSON.stringify(marks));
  assert.equal(marks.a.f, '0', 'starts from nought: ' + JSON.stringify(marks.a));
  assert.equal(marks.b.f, '0.0M', 'start text as the page wrote it');
  assert.ok(marks.a.ms > 1100 && marks.a.ms < 2300, 'about 1.6 seconds: ' + marks.a.ms);
  assert.ok(marks.a.p[4] > 0.75, 'its pace is kept (eases out: most of the way by half time): ' + marks.a.p);

  // The copy: the page as saved, the site's script gone, our counter in its place.
  const $ = load((await page.content()).replace(/<script>[\s\S]*?<\/script>/, ''));
  assert.equal(countUps($), 3);
  const copy = await ctx.newPage();
  await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: $.html() }));
  await copy.goto('https://copy.test/'); await sleep(400);
  const T = (id) => copy.evaluate((id) => document.getElementById(id).textContent.trim(), id);
  assert.equal(await copy.evaluate(() => document.getElementById('b').parentElement.textContent), '$4.3M');
  assert.equal(await T('a'), '724', 'out of view it holds its value');
  await copy.evaluate(() => scrollTo(0, 1100)); await sleep(350);
  const mid = { a: await T('a'), b: await T('b'), c: await T('c') };
  assert.ok(+mid.a > 50 && +mid.a < 724, 'counting a moment after it comes into view: ' + JSON.stringify(mid));
  assert.match(mid.b, /^\d\.\dM$/, 'written like the end value, one decimal and its letter: ' + mid.b);
  assert.match(mid.c, /^(\d{1,2},\d{3}|\d{1,3})$/, 'thousands grouped like the end value: ' + mid.c);
  await sleep(2400);
  assert.deepEqual([await T('a'), await T('b'), await T('c'), await T('still')], ['724', '4.3M', '12,500', '58'], 'ends on the saved values');
  await copy.evaluate(() => scrollTo(0, 0)); await sleep(300); await copy.evaluate(() => scrollTo(0, 1100)); await sleep(300);
  assert.equal(await T('a'), '724', 'counts once only');
  console.log('count up: ok', JSON.stringify(marks.a));
} finally { await browser.close(); }
process.exit(0);
