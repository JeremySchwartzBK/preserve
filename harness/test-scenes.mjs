// A product demo that plays itself in a loop (a question typed out, a bar that grows, a figure that counts up, then
// all of it again every four seconds), done by the site's code rewriting texts and styles: the copy, without that
// code, showed one frozen moment. The recorder keeps one period and our stand-in plays it round (ramp.com's demos,
// 2026-12-12). Also: cards whose places come round only every third step are given the long period, not the step;
// a part that only arrives once (an entrance) is not a scene. No platform set. Usage: node test-scenes.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { scenes } = await import('./capture.mjs');
const { SCENE_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.demo{position:relative;width:600px;height:300px;margin:40px;background:#eef}.bar{position:absolute;left:20px;top:120px;height:20px;width:0;background:#36c}
.fan{position:relative;width:600px;height:220px;margin:40px;background:#fee}.fan div{position:absolute;top:40px;width:100px;height:100px;background:#c63}
.once{width:600px;height:200px;margin:40px;background:#efe}</style></head><body>
<div class="demo" id="demo"><p id="q"></p><div class="bar" id="bar"></div><p id="n" style="position:absolute;top:160px">0</p><svg width="100" height="100" style="position:absolute;right:20px;top:20px"><circle id="dot" cx="50" cy="50" r="5" fill="#c33"/></svg></div>
<div style="height:500px"></div>
<div class="fan" id="fan"><div id="c0"></div><div id="c1"></div><div id="c2"></div></div>
<div style="height:700px"></div>
<div class="once" id="once"><p id="o" style="opacity:0">Arrives once</p></div>
<div style="height:900px"></div>
<script>
var Q = 'How much is spent?', q = document.getElementById('q'), bar = document.getElementById('bar'), n = document.getElementById('n'), t0 = performance.now();
function demo(now) { var t = (now - t0) % 4000;
  var chars = Math.max(0, Math.min(Q.length, Math.floor(t / 60))); if (t > 3500) chars = 0; var s = Q.slice(0, chars); if (q.textContent !== s) q.textContent = s;
  var p = t < 1500 ? 0 : t < 2500 ? (t - 1500) / 1000 : t < 3500 ? 1 : 0; bar.style.width = (p * 400).toFixed(1) + 'px'; bar.style.opacity = String(0.4 + 0.6 * p);
  var v = String(Math.round(p * 250)); if (n.textContent !== v) n.textContent = v;
  document.getElementById('dot').setAttribute('r', (5 + 30 * p).toFixed(2));
  requestAnimationFrame(demo); }
requestAnimationFrame(demo);
var C = [0, 1, 2].map(function (i) { return document.getElementById('c' + i); }), places = [40, 240, 440], at = [0, 1, 2], f0 = 0, from = places.slice();
C.forEach(function (c, i) { c.style.transform = 'translateX(' + places[i] + 'px)'; });
function fan(now) { var p = Math.min(1, (now - f0) / 400); C.forEach(function (c, i) { var x = from[i] + (places[at[i]] - from[i]) * p; c.style.transform = 'translateX(' + x.toFixed(1) + 'px)'; }); if (p < 1) requestAnimationFrame(fan); }
setInterval(function () { from = at.map(function (j) { return places[j]; }); at = at.map(function (j) { return (j + 1) % 3; }); f0 = performance.now(); requestAnimationFrame(fan); }, 1500);
new IntersectionObserver(function (en, io) { if (!en[0].isIntersecting) return; io.disconnect(); var o = document.getElementById('o'), s = performance.now(); (function f(now) { var p = Math.min(1, (now - s) / 600); o.style.opacity = String(p); if (p < 1) requestAnimationFrame(f); })(s); }).observe(document.getElementById('once'));
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await scenes(page);
  assert.equal(rec.kept, 2, 'the demo and the fan are kept, the entrance is not: ' + JSON.stringify(rec));
  const T = rec.scenes.map((s) => s.T).sort((a, b) => a - b);
  assert.ok(Math.abs(T[0] - 4000) < 150, 'the demo comes round every four seconds: ' + T);
  assert.ok(Math.abs(T[1] - 4500) < 150, 'the fan comes round every third step (4.5 s), not every step: ' + T);
  assert.ok(!(await page.evaluate(() => document.getElementById('o').hasAttribute('data-pv-sc'))), 'the part that arrives once is in no scene');
  // The copy: the page as saved, the site's code gone, our stand-in in its place.
  const html = (await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', SCENE_SCRIPT + '</body>');
  assert.ok(html.includes('preserve-scenes-data'), 'the scenes travel with the page');
  const copy = await ctx.newPage();
  await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await copy.goto('https://copy.test/'); await sleep(200);
  // Over one period the copy's demo passes through what the live one does: text typed out and cleared, the bar
  // growing to its full width and back to nothing, the figure counting up to 250.
  const seen = await copy.evaluate(async () => { const o = { q: new Set(), w: [], n: new Set() }, s = performance.now(); while (performance.now() - s < 4300) { o.q.add(document.getElementById('q').textContent); o.w.push(parseFloat(getComputedStyle(document.getElementById('bar')).width)); o.n.add(document.getElementById('n').textContent); await new Promise((r) => requestAnimationFrame(r)); } return { q: [...o.q], wmax: Math.max(...o.w), wmin: Math.min(...o.w), mids: o.w.filter((w) => w > 40 && w < 360).length, n: [...o.n] }; });
  assert.ok(seen.q.includes('How much is spent?') && seen.q.includes('') && seen.q.some((x) => x.length > 3 && x.length < 12), 'the question is typed out and cleared: ' + JSON.stringify(seen.q.slice(0, 8)));
  assert.ok(seen.wmax > 395 && seen.wmin < 5 && seen.mids >= 10, 'the bar grows through the widths in between: ' + JSON.stringify([seen.wmin, seen.wmax, seen.mids]));
  assert.ok(seen.n.includes('250') && seen.n.includes('0') && seen.n.length > 8, 'the figure counts up: ' + seen.n.length);
  const rs = await copy.evaluate(async () => { const o = new Set(), s = performance.now(); while (performance.now() - s < 4300) { o.add(Math.round(+document.getElementById('dot').getAttribute('r'))); await new Promise((r) => requestAnimationFrame(r)); } return [...o]; });
  assert.ok(rs.includes(5) && rs.includes(35) && rs.length > 6, 'the drawn circle grows by its own attribute: ' + rs);
  // The fan's cards trade places in the copy: each card is seen at all three places within its period.
  await copy.evaluate(() => scrollTo(0, 700)); await sleep(300);
  const xs = await copy.evaluate(async () => { const o = [new Set(), new Set(), new Set()], s = performance.now(); while (performance.now() - s < 4800) { [0, 1, 2].forEach((i) => o[i].add(Math.round(new DOMMatrix(getComputedStyle(document.getElementById('c' + i)).transform).m41 / 10) * 10)); await new Promise((r) => setTimeout(r, 50)); } return o.map((s) => [40, 240, 440].every((x) => s.has(x))); });
  assert.deepEqual(xs, [true, true, true], 'each card visits every place');
  console.log('scenes: ok', JSON.stringify(rec.scenes));
} finally { await browser.close(); }
process.exit(0);
