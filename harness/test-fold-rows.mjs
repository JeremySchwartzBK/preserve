// Fold-out rows on the phone (questions, the columns at the foot): recorded as shutting on a second tap though the middle
// of the opened row is its contents, not its heading (interact.mjs pressHeading), and the check that taps them twice on
// both pages (fold-rows.mjs). Hikeep, Murs du Temps, Glacier; Shopify, 2026-12-29.
// Usage: node test-fold-rows.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');
const { probeFoldRows, foldRowFaults } = await import('./fold-rows.mjs');

// `how`: what the second tap on a row does: 'shut' (as live), 'stay', or nothing opens at all ('dead').
const site = (how) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}main{height:900px;background:#eef}summary{height:60px;list-style:none}.in{height:260px;background:#cde}details{border-top:1px solid #999}</style></head>
<body><header><button aria-expanded="false" style="width:300px;height:40px">Menu</button></header><main></main><footer><details id="a"><summary>Explore</summary><div class="in">About us, our story</div></details><details id="b"><summary>Support</summary><div class="in">Help and returns</div></details></footer>
<script>document.querySelectorAll('details').forEach(function(d){d.addEventListener('click',function(e){var s=e.target.closest('summary');if(!s)return;e.preventDefault();if(HOW==='dead')return;d.open=HOW==='stay'?true:!d.open})})
//# sourceURL=https://theme.example/x.js
</script></body></html>`.replace(/HOW/g, JSON.stringify(how));

// Rows as Shopify's themes write them: the <details> itself says it is open and hears the taps.
const ROWS = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}main{height:900px;background:#eef}summary{height:60px;list-style:none}.in{height:260px;background:#cde}.tail{height:900px}</style></head>
<body><main></main><footer><details aria-expanded="false"><summary>Explore</summary><div class="in">About us, our story</div></details><details aria-expanded="false"><summary>Support</summary><div class="in">Help and returns</div></details></footer><div class="tail"></div>
<script>document.querySelectorAll('details').forEach(function(d){d.addEventListener('click',function(e){if(!e.target.closest('summary'))return;e.preventDefault();d.open=!d.open;d.setAttribute('aria-expanded',d.open)})})
//# sourceURL=https://theme.example/x.js
</script></body></html>`;

// Questions of which one at a time is open, all shut at rest: rows, not tabs (Buzzclear). Low in the window,
// so that with the next one open instead the screen looks nearly as it did at rest.
const ASKS = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}main{height:580px;background:#eef}summary{list-style:none}.head{display:flex;justify-content:space-between;height:60px}.in{height:160px;background:#cde}.tail{height:900px}</style></head>
<body><main></main><div class="box">${['How does it work?', 'How much should you take?', 'What is it made of?'].map((q) => `<div class="accordion"><details><summary><div class="head"><h3>${q}</h3><h3 class="plus">+</h3></div></summary><div class="in">An answer</div></details></div>`).join('')}</div><div class="tail"></div>
<script>(function(){var all=[].slice.call(document.querySelectorAll('details'));document.querySelector('.box').addEventListener('click',function(e){var d=e.target.closest('summary')&&e.target.closest('details');if(d)all.forEach(function(o){if(o!==d)o.open=false})})})()
//# sourceURL=https://theme.example/x.js
</script></body></html>`;

const browser = await launch();
try {
  const record = async (off, body = ROWS) => {
    if (off) process.env.PRESERVE_OFF = off;
    const c = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true }); await c.route('https://rows.test/**', (r) => r.fulfill({ contentType: 'text/html', body })); await c.addInitScript(LISTEN_INIT);
    const p = await c.newPage(); await p.goto('https://rows.test/'); const r = await recordInteractions(p, 'mobile'); await c.close(); delete process.env.PRESERVE_OFF; return r.states.map((s) => !!(s.u || {}).again);
  };
  const on = await record(), off = await record('pressHeading');
  assert.deepEqual(on, [true, true], 'both rows shut on a second tap: ' + JSON.stringify(on));
  assert.ok(!off.includes(true), 'pressed in its middle, an opened row was not seen to shut: ' + JSON.stringify(off));

  const asks = await record('', ASKS); assert.deepEqual(asks, [true, true, true], 'each question shuts on a second tap: ' + JSON.stringify(asks));

  const http = await import('node:http');
  const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(site(q.url.slice(1))); }); await new Promise((r) => srv.listen(0, r));
  const at = (h) => probeFoldRows(browser, `http://localhost:${srv.address().port}/${h}`);
  const [live, same, stay, dead] = await Promise.all(['shut', 'shut', 'stay', 'dead'].map(at)); srv.close();
  assert.deepEqual(live.map((r) => r.name).sort(), ['explore', 'support'], 'the rows of the page, not the header button: ' + JSON.stringify(live));
  assert.deepEqual(foldRowFaults(live, same), { dead: [], stays: [] }, 'alike on both pages');
  assert.equal(foldRowFaults(live, stay).stays.length, 2, 'rows that stay open: ' + JSON.stringify(stay)); assert.equal(foldRowFaults(live, dead).dead.length, 2, 'rows that do nothing: ' + JSON.stringify(dead));
  assert.deepEqual(foldRowFaults(stay, same), { dead: [], stays: [] }, 'a row that stays open on the live page asks nothing of the copy');
} finally { await browser.close(); }
console.log('fold rows: ok');
process.exit(0);
