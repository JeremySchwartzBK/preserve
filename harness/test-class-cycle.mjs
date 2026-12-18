// A class on the body that the site's own code switches on a timer, round and round, with a stylesheet that shows a
// different slide for each (spot check 3, 2026-12-17: the copy froze on one slide). The capture must find the round,
// its timing and its dots, and the copy's stand-in must play it again and answer the dots. Made-up page.
// Usage: node test-class-cycle.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { classCycles, classCyclesArm } from './capture.mjs';
import { TCYC_SCRIPT } from './build.mjs';

const html = `<!doctype html><style>
.s{position:absolute;inset:0;opacity:0;transition:opacity .2s}.one .s1,.two .s2,.three .s3{opacity:1}
.dots span{display:inline-block;width:14px;height:14px;border:1px solid #000;border-radius:50%}
.one .dots span:nth-child(1),.two .dots span:nth-child(2),.three .dots span:nth-child(3){background:#000}
.icons i{display:inline-block;width:20px;height:20px;background:#888}</style>
<body class="page one late" style="margin:0"><div class="icons"><i></i><i></i><i></i></div>
<div style="position:relative;width:600px;height:200px"><div class="s s1" style="background:#a33"></div><div class="s s2" style="background:#3a3"></div><div class="s s3" style="background:#33a"></div></div>
<div class="dots"><span></span><span></span><span></span></div>
<script id="owner">var names=['one','two','three'],i=0,t;function go(k){document.body.classList.remove(names[i]);i=k%3;document.body.classList.add(names[i]);clearTimeout(t);t=setTimeout(function(){go(i+1)},1000)}
t=setTimeout(function(){go(1)},1000);[].forEach.call(document.querySelectorAll('.dots span'),function(d,k){d.onclick=function(){go(k)}});
setTimeout(function(){document.body.classList.remove('late')},300);</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(html); await page.evaluate(classCyclesArm);
  const r = await classCycles(page, { quietMs: 3000, maxMs: 15000 });
  assert.equal(r.found, 1, 'the round is found: ' + JSON.stringify(r));
  assert.equal(r.on, 'body'); assert.equal(r.stops, 3);
  assert.ok(r.dt.every((d) => d >= 900 && d <= 1150), 'each stop lasts about a second: ' + JSON.stringify(r.dt));
  assert.equal(r.dots, 3, 'its dots are found, the row of grey squares is not: ' + JSON.stringify(r));
  const cfg = await page.evaluate(() => JSON.parse(document.body.getAttribute('data-pv-tcyc')));
  assert.deepEqual([...cfg.v].sort(), ['one', 'three', 'two'], 'only the names that take turns: ' + JSON.stringify(cfg.v));
  assert.equal(await page.evaluate(() => document.querySelectorAll('.icons [data-pv-tcd]').length), 0);
  // A page whose root never changes costs nothing once it has been armed for the quiet time.
  const quiet = await browser.newPage(); await quiet.setContent('<body class="a">x</body>'); await quiet.evaluate(classCyclesArm); await quiet.waitForTimeout(700);
  const t0 = Date.now(), q = await classCycles(quiet, { quietMs: 600, maxMs: 15000 });
  assert.equal(q.found, 0); assert.ok(Date.now() - t0 < 400, 'no wait on a quiet page: ' + (Date.now() - t0)); await quiet.close();

  // The copy: the owner's script gone, ours in its place.
  const saved = await page.evaluate(() => { document.getElementById('owner').remove(); return document.documentElement.outerHTML; });
  await page.close();
  const copy = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', TCYC_SCRIPT + '</body>'));
  const now = () => copy.evaluate(() => ['one', 'two', 'three'].filter((c) => document.body.classList.contains(c)).join('+'));
  const order = ['one', 'two', 'three'], a = await now();
  assert.ok(order.includes(a), 'one name at a time: ' + a);
  await copy.waitForTimeout(1250);
  const b = await now();
  assert.equal(b, order[(order.indexOf(a) + 1) % 3], `it moves on to the next stop by itself: ${a} then ${b}`);
  assert.ok(await copy.evaluate(() => (document.documentElement.getAttribute('data-pv-tcs') || '').startsWith('0:')), 'and names the stop on the root');
  const target = order[(order.indexOf(b) + 2) % 3];
  await copy.click(`.dots span:nth-child(${order.indexOf(target) + 1})`);
  assert.equal(await now(), target, 'a press on a dot goes to its stop');
  await copy.waitForTimeout(600);
  assert.equal(await now(), target, 'and the wait starts over from the press');
  assert.equal(await copy.evaluate(() => +getComputedStyle(document.querySelector('.s' + (['one', 'two', 'three'].indexOf(document.body.className.match(/one|two|three/)[0]) + 1))).opacity), 1);
  console.log('class cycle: ok');
} finally { await browser.close(); }
