// A press the site makes from a timer of its own is kept from landing while the press recorder works (interact.mjs).
// monmariagedigital.fr turns its first-screen tabs every five seconds by "clicking" the next tab, and its phone menu
// closes on any click outside it: the menu shut by itself between our press and our second press, read as "opens
// over the page and does not close", and did nothing in the copy (fourth Webflow clean test, 2026-12-26). A click by
// script that answers a real press (a custom button that clicks a hidden one) still lands. PRESERVE_OFF=timerClicks
// So does one that comes a moment after the press (Homebred's search button loads what it needs, then clicks the opener
// of its window; Shopify working set, 2027-01-02). PRESERVE_OFF=clickSoonAfter
// Usage: node test-acts-timer-clicks.mjs   (needs Playwright's Chromium)
process.env.PRESERVE_PLATFORMS = 'webflow'; process.env.PRESERVE_PLATFORM = 'webflow';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body{margin:0;font:16px sans-serif} header{height:60px;background:#eee;position:relative}
.burger{position:absolute;left:10px;top:10px;width:40px;height:40px;background:#333;cursor:pointer} .menu{display:none;position:absolute;top:60px;left:0;width:100%;height:300px;background:#157;z-index:5} header.open .menu{display:block}
.tabs{height:60px} .tab{display:inline-block;width:80px;height:40px;background:#ccc} .tab.on{background:#c33}
.proxy{margin:420px 8px 8px;height:50px;background:#edd;cursor:pointer} .real{position:absolute;left:-999px} .panel{display:none;height:120px;background:#b84} .panel.open,.find.open{display:block} .late{margin:8px;height:50px;background:#dde;cursor:pointer} .find{display:none;height:120px;background:#4a8}
</style></head><body>
<header><div class="burger" role="button" aria-label="Open menu"></div><div class="menu">Menu</div></header>
<div class="tabs"><span class="tab on"></span><span class="tab"></span><span class="tab"></span></div>
<div class="proxy" role="button">More about us</div><button class="real" tabindex="-1">real</button><div class="panel">Answer</div>
<div class="late" role="button">Find</div><div><button class="opener real" tabindex="-1">opener</button></div><div class="find">Search box</div>
<div style="height:900px"></div>
<script>
var h = document.querySelector('header');
document.querySelector('.burger').addEventListener('click', function (e) { h.classList.toggle('open'); e.stopPropagation(); });
document.addEventListener('click', function (e) { if (!e.target.closest('.menu')) h.classList.remove('open'); });
var tabs = [].slice.call(document.querySelectorAll('.tab')), n = 0;
tabs.forEach(function (t, i) { t.addEventListener('click', function () { tabs.forEach(function (x) { x.classList.remove('on'); }); t.classList.add('on'); window.__turns = (window.__turns || 0) + 1; }); });
setInterval(function () { tabs[++n % 3].click(); }, 250);
document.querySelector('.proxy').addEventListener('click', function (e) { e.stopPropagation(); document.querySelector('.real').click(); });
document.querySelector('.real').addEventListener('click', function (e) { e.stopPropagation(); document.querySelector('.panel').classList.toggle('open'); });
document.querySelector('.late').addEventListener('click', function (e) { e.stopPropagation(); setTimeout(function () { document.querySelector('.opener').click(); }, 12); });
document.querySelector('.opener').addEventListener('click', function (e) { e.stopPropagation(); document.querySelector('.find').classList.toggle('open'); });
</script></body></html>`;

const browser = await launch();
const record = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'mobile');
  // Once the recorder is done the site's own timer presses land again.
  const t0 = await page.evaluate(() => window.__turns || 0); await page.waitForTimeout(1200); const t1 = await page.evaluate(() => window.__turns || 0);
  await ctx.close(); return { rec, kept: rec.states.map((s) => s.what), after: t1 - t0 };
};
try {
  const on = await record(false);
  assert.ok(on.kept.some((w) => /burger/.test(w)), 'the menu button is kept: ' + JSON.stringify(on.kept) + ' ' + JSON.stringify(on.rec.skipped));
  assert.ok(on.rec.states.find((s) => /burger/.test(s.what)).u.again, 'and closes on a second press');
  assert.ok(on.rec.states.find((s) => /burger/.test(s.what)).seen > 0.3, 'with the menu itself seen open');
  assert.ok(on.kept.some((w) => /proxy/.test(w)), 'a button that clicks a hidden one by script still works: ' + JSON.stringify(on.kept));
  assert.ok(on.rec.timerClicks > 0, 'timer presses were stopped meanwhile');
  assert.ok(on.after >= 1, 'and land again afterwards: ' + on.after);
  assert.ok(on.kept.some((w) => /late/.test(w)), 'a button whose answering click comes a moment later works too: ' + JSON.stringify(on.kept));
  const soon = await record('clickSoonAfter');
  assert.ok(!soon.kept.some((w) => /late/.test(w)), 'switched off: that one is left out');
  const off = await record('timerClicks');
// The site's timer goes on turning the tabs, and by luck of timing such a turn (one tab, a hundredth of the
  // window) is put down to the button: what counts is that the menu itself, over a third of the window, is not seen.
  const b = off.rec.states.find((x) => /burger/.test(x.what));
  assert.ok((!b || b.seen < 0.1) && !off.rec.timerClicks, 'switched off: the menu, shut by the timer before it can be looked at, is not seen: ' + JSON.stringify(b) + ' ' + JSON.stringify(off.rec.skipped));
  console.log('ok: timer presses are kept from landing while controls are tried');
} finally { await browser.close(); }
process.exit(0);
