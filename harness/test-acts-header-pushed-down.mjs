// What sits at the top of the page is pressed first, the phone menu above all (interact.mjs, the candidates' order).
// "At the top" was the first 200 px. A notice above the header pushes the header down: Dune Security's phone menu
// button sat at 233 under a 197 px notice, was the seventeenth press in line, the time was up before its turn and the
// menu did nothing in the copy (third Webflow clean test, 2026-12-26). A control inside the page's header or
// navigation, in the upper half of the first window, is at the top too. PRESERVE_OFF=pressHeadTop
// Usage: node test-acts-header-pushed-down.mjs   (needs Playwright's Chromium)
process.env.PRESERVE_PLATFORMS = 'webflow'; process.env.PRESERVE_PLATFORM = 'webflow';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body{margin:0;font:16px sans-serif} .notice{height:220px;background:#223;color:#fff} header{height:60px;background:#eee;position:relative}
.burger{position:absolute;left:10px;top:10px;width:40px;height:40px;background:#333;cursor:pointer} .menu{display:none;position:absolute;top:60px;left:0;width:100%;height:300px;background:#157;z-index:5} header.open .menu{display:block}
.fold{margin:8px;background:#edd;cursor:pointer} .fold .in{display:none;height:120px;background:#b84} .fold.open .in{display:block}
body{display:flex;flex-direction:column} .notice{order:0} header{order:1} .fold,.tail{order:2}
</style></head><body><div class="notice">Notice</div>
<div class="fold"><div style="height:50px">Question one</div><div class="in">Answer</div></div><div class="fold"><div style="height:50px">Question two</div><div class="in">Answer</div></div>
<header><div class="burger" role="button" aria-label="Open menu"></div><div class="menu">Menu</div></header>
<div class="tail" style="height:900px"></div>
<script>
[].forEach.call(document.querySelectorAll('.fold'), function (f) { f.addEventListener('click', function () { f.classList.toggle('open'); }); });
document.querySelector('.burger').addEventListener('click', function () { document.querySelector('header').classList.toggle('open'); });
</script></body></html>`;

const browser = await launch();
const record = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'pressHeadTop'; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'mobile');
  await ctx.close(); return rec.states.map((s) => s.what);
};
try {
  const on = await record(false);
  assert.ok(on.length >= 2 && /burger/.test(on[0]), 'the menu button in the pushed-down header is the first press kept: ' + JSON.stringify(on));
  const off = await record(true);
  assert.ok(off.findIndex((w) => /burger/.test(w)) > 0, 'switched off: it waits behind what lies above it in the markup: ' + JSON.stringify(off));
  console.log('ok: a control in a header pushed down by a notice is still pressed first');
} finally { await browser.close(); }
process.exit(0);
