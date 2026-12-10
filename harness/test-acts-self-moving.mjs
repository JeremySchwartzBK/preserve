// A drawing that animates itself is not a press's doing. AI Fringe's section holds a link and a Lottie of pulsing
// circles that starts as the section is first touched; the recorder took the circles' changing paths for what a click
// on the section does, made the whole section "a press", and the link inside it then left the copy without the
// "snapshot" note (first Webflow round, 2026-12-10). What keeps changing by itself is left out; a real toggle beside
// it is still recorded. Usage: node test-acts-self-moving.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'webflow';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#sec{height:400px;background:#eef;cursor:pointer}#panel{display:none;height:200px;background:#3a6}#panel.open{display:block}
#tog{width:120px;height:44px}</style></head><body>
<button id="tog">More</button><div id="panel">Hello there</div>
<div id="sec"><a id="lnk" href="/2023">Last year</a>
<svg width="300" height="300" viewBox="-150 -150 300 300"><g id="g" style="display:none"><path id="p" fill="#06c" d="M0,-27 L27,0 L0,27 L-27,0z"/></g><circle id="c" r="10" cx="100" cy="100"/></svg></div>
<script>
document.getElementById('tog').addEventListener('click', function () { document.getElementById('panel').classList.toggle('open'); });
var on = false, t0 = 0;
document.getElementById('sec').addEventListener('click', function () { if (on) return; on = true; t0 = performance.now();
  document.getElementById('g').style.display = 'block';
  (function f() { var r = 60 + 50 * Math.sin((performance.now() - t0) / 300); document.getElementById('p').setAttribute('d', 'M0,-' + r + ' L' + r + ',0 L0,' + r + ' L-' + r + ',0z'); requestAnimationFrame(f); })(); });
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const got = await page.evaluate(() => ({ tog: document.getElementById('tog').hasAttribute('data-pv-at'), sec: document.getElementById('sec').outerHTML.slice(0, 200), marked: !!document.querySelector('#sec[data-pv-at], #sec[data-pv-actc], #sec [data-pv-actc]') }));
  assert.ok(got.tog, 'the real toggle is recorded: ' + JSON.stringify(rec));
  assert.equal(got.marked, false, 'the section with the self-moving drawing is not a press: ' + got.sec);
  console.log('acts self-moving: ok');
} finally { await browser.close(); }
process.exit(0);
