// A menu panel as tall as the window (an owner's mega menu, spot check 4, 2026-12-18): it opens when the pointer is on
// its link and stays open while the pointer is on the panel. The recorder moved the pointer "away" to the bottom of the
// window, which the panel covers, saw the menu still open, and left it out as "hover that does not undo"; the menu
// never opened in the copy. The pointer now goes where nothing that opened lies (here: out of the window), and the
// menu is kept as one that closes when the pointer leaves. A second panel that really never closes is still left out.
// No platform set: this is general. Usage: node test-acts-hover-tall-panel.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const site = (sticks) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
header{height:60px;background:#fff;display:flex;gap:40px;padding:0 40px;align-items:center;position:relative;z-index:5}
header a{padding:10px}
.panel{position:fixed;inset:0;z-index:3;background:#224;color:#fff;padding:120px 60px;opacity:0;visibility:hidden;transition:opacity .2s}
.panel.is-open{opacity:1;visibility:visible}
main{height:1400px;padding:40px;background:#eee}</style></head><body>
<header><a href="/a">About</a><a href="/more" id="more">More</a></header>
<div class="panel" id="panel"><p>Planner</p><p>Courses</p><p>Discount codes</p></div>
<main>Page</main>
<script>
var panel = document.getElementById('panel'), more = document.getElementById('more'), t = 0;
function shut() { ${sticks ? '' : "t = setTimeout(function () { panel.classList.remove('is-open'); }, 80);"} }
more.addEventListener('mouseenter', function () { clearTimeout(t); panel.classList.add('is-open'); });
more.addEventListener('mouseleave', shut); panel.addEventListener('mouseenter', function () { clearTimeout(t); }); panel.addEventListener('mouseleave', shut);
</script></body></html>`;

const browser = await launch();
try {
  for (const sticks of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: site(sticks) }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(500);
    const rec = await recordInteractions(page, 'desktop');
    if (!sticks) {
      assert.equal(rec.kept, 1, 'the menu as tall as the window is recorded: ' + JSON.stringify(rec));
      assert.ok(rec.states[0].k === 'h' && rec.states[0].u && rec.states[0].u.leave, 'as a hover that closes when the pointer leaves: ' + JSON.stringify(rec.states));
      assert.ok(!(await page.evaluate(() => document.getElementById('panel').classList.contains('is-open'))), 'and it is shut when the recorder is done');
    } else {
      assert.equal(rec.kept, 0, 'one that never closes is still left out: ' + JSON.stringify(rec));
      assert.ok((rec.skipped || {})['hover that does not undo'], JSON.stringify(rec.skipped));
    }
    await ctx.close();
  }
  console.log('acts hover tall panel: ok');
} finally { await browser.close(); }
process.exit(0);
