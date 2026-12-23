// A press's parts keep their numbers when the site draws them again after the press. Pluto's phone menu button and the
// parts its press changes were drawn again by Framer once the menu had closed: their numbers (data-pv-at) went with
// them, and the copy's menu button did nothing (custom-built sites, round 1, 2026-12-22). The recorder notes each part
// it numbers with the capture's other marks (noteMarks), and restoreMarks puts the numbers back.
// Usage: node test-acts-redrawn-marks.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { noteMarks, restoreMarks } from './capture.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{height:60px;display:flex;justify-content:flex-end}
#menu{position:fixed;left:0;top:60px;width:100%;height:400px;background:#222;color:#fff;visibility:hidden}#menu.open{visibility:visible}.gap{height:2000px}</style></head>
<body><header><button class="burger" aria-expanded="false" aria-label="Open menu">Menu</button></header><nav id="menu"><a href="#a">Work</a></nav><div class="gap"></div>
<script>(function () {
  var open = false;
  // Like a framework: every change of state draws the header again from nothing, a moment later.
  var draw = function () { var h = document.querySelector('header'); var n = h.cloneNode(false);
    n.innerHTML = '<button class="burger" aria-expanded="' + open + '" aria-label="' + (open ? 'Close menu' : 'Open menu') + '">Menu</button>';
    h.replaceWith(n); n.querySelector('.burger').addEventListener('click', toggle); };
  var toggle = function () { open = !open; document.getElementById('menu').classList.toggle('open', open); document.querySelector('.burger').setAttribute('aria-expanded', String(open)); setTimeout(draw, 1500); };
  document.querySelector('.burger').addEventListener('click', toggle);
})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  await page.evaluate(noteMarks);
  const rec = await recordInteractions(page, 'mobile');
  assert.ok(rec.kept >= 1, 'the menu button was kept: ' + JSON.stringify(rec).slice(0, 300));
  await sleep(2000);
  const lost = await page.evaluate(() => !document.querySelector('.burger').hasAttribute('data-pv-at'));
  assert.ok(lost, 'the site drew its button again, without our number');
  const r = await page.evaluate(restoreMarks);
  const now = await page.evaluate(() => document.querySelector('.burger').getAttribute('data-pv-at'));
  assert.ok(now !== null, 'the number is back on the button: ' + JSON.stringify(r));
} finally { await browser.close(); }
console.log('acts-redrawn-marks: ok');
