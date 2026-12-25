// A header that listens for the pointer holds menus that each open under the pointer and shut a moment after it has
// gone. The header's own turn rests the pointer on one of its menus, which opens; that change belongs to the menu's
// own turn and is left out of the header's record. Left out of the undo as well, the menu was opened again by our own
// putting-back of what followed, after the store had shut it, and SoccerMaxx's copy was saved with its Apparel menu
// open over every screen (Shopify working set, 2026-12-23). Usage: node test-acts-hover-inner-undo.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#head{position:relative;display:flex;height:80px;background:#eee}#head.hov{background:#dde}.menu{flex:1;position:relative;line-height:80px;text-align:center}
.panel{display:none;position:absolute;left:0;top:80px;width:100%;height:200px;background:#246;color:#fff}.menu[data-open] .panel{display:block}</style></head><body>
<div id="head">${[0, 1, 2].map((i) => `<div class="menu" id="m${i}">Menu ${i}<div class="panel">Links of menu ${i}, a good many of them here</div></div>`).join('')}</div>
${'<p>More of the page under the header.</p>'.repeat(60)}
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  var h = document.getElementById('head');
  h.addEventListener('mouseenter', function () { h.classList.add('hov'); }); h.addEventListener('mouseleave', function () { h.classList.remove('hov'); });
  [0, 1, 2].forEach(function (i) { var m = document.getElementById('m' + i), t = 0;
    m.addEventListener('mouseenter', function () { clearTimeout(t); m.setAttribute('data-open', ''); });
    m.addEventListener('mouseleave', function () { t = setTimeout(function () { m.removeAttribute('data-open'); }, 900); }); });
});`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  // Only the header gets its turn here, as on a page where the time runs out before the menus' own turns.
  const rec = await recordInteractions(page, 'desktop', { maxCand: 1 });
  assert.equal(rec.tried, 1, 'only the header was tried: ' + JSON.stringify(rec).slice(0, 300));
  await page.mouse.move(-1, -1); await sleep(1500);
  const open = await page.evaluate(() => [...document.querySelectorAll('.menu[data-open]')].map((e) => e.id));
  assert.deepEqual(open, [], 'no menu is left open once the recorder is done: ' + open + ' ' + JSON.stringify(rec && rec.skipped));
  assert.equal(await page.evaluate(() => document.getElementById('head').classList.contains('hov')), false, 'nor the header in its pointer look');
  console.log('acts hover inner undo: ok');
} finally { await browser.close(); }
