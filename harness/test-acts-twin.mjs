// A page that makes its background drawing surface anew whenever something opens (Squarespace's moving background art
// does on every change of the page's width, which a window that locks scrolling causes) had every such press read as
// "replaces part of the page" and left out, and our undo put the old, dead surface back in place of the live one
// (Capstones' seven pop-up windows, kept in two runs of three; 2026-12-15). An empty part taken out and made anew in
// the same place is now left out of what the press did. No platform set: this is general. Usage: node test-acts-twin.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
.bg{position:absolute;inset:0;z-index:-1}.bg canvas{width:100%;height:100%}
#panel{display:none;position:fixed;left:200px;top:120px;width:600px;height:400px;background:#224;color:#fff;padding:30px}
#panel.open{display:block}main{height:1200px;padding:40px;position:relative}</style></head><body>
<main><div class="bg" id="bg"><canvas class="art"></canvas></div><button id="b" style="font-size:20px;padding:12px">More about us</button>
<p>Some words on the page that stay where they are whatever is pressed.</p></main>
<div id="panel"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" width="200" height="100" alt=""><p>Who we are, what we do and how to reach us, in a window over the page.</p><button id="x" aria-label="Close">×</button></div>
<script>
var bg = document.getElementById('bg'), panel = document.getElementById('panel');
function redraw() { var old = bg.querySelector('canvas'), c = document.createElement('canvas'); c.className = 'art'; old.remove(); bg.appendChild(c); window.liveCanvas = c; c.getContext('2d').fillRect(0, 0, 10, 10); }
window.liveCanvas = bg.querySelector('canvas');
function set(on) { panel.classList.toggle('open', on); setTimeout(redraw, 30); }
document.getElementById('b').addEventListener('click', function () { set(!panel.classList.contains('open')); });
document.getElementById('x').addEventListener('click', function () { set(false); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  assert.ok(!(rec.skipped || {})['replaces part of the page'], 'the surface made anew is not the press replacing part of the page: ' + JSON.stringify(rec));
  assert.ok(rec.kept >= 1, 'the window is recorded: ' + JSON.stringify(rec));
  const c = await page.evaluate(() => ({ n: document.querySelectorAll('#bg canvas').length, live: document.querySelector('#bg canvas') === window.liveCanvas }));
  assert.deepEqual(c, { n: 1, live: true }, 'the page keeps the one surface it draws on now, not an old one put back');
  console.log('acts twin: ok', JSON.stringify({ kept: rec.kept }));
} finally { await browser.close(); }
process.exit(0);
