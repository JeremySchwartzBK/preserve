// What the pointer happens to rest on is not something that changes with the window's width. A hero of three columns
// shows each column's picture when it is pointed at; the capture's pointer rested mid-window, a different column came
// under it at each width the width pass tried, the class marking the shown picture was written down as following the
// window, and the copy opened at 1024 or 1728 on a different picture than the live page (Tenn Travel, a third of the
// first screen "differs at other widths"; Shopify round 4, 2026-12-22). The pointer is parked in the corner for the
// width pass. Usage: node test-width-pointer-parked.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { widthSizes } = await import('./capture.mjs');

const SITE = `<!doctype html><body style="margin:0"><style>#hero{display:flex;height:500px}.col{flex:1;background:#ddd}.col.active{background:#246}</style>
<div id="hero"><div class="col active" id="c0"></div><div class="col" id="c1"></div><div class="col" id="c2"></div></div><p>Words under the hero</p>
<script>[].forEach.call(document.querySelectorAll('.col'),function(c){c.addEventListener('mouseenter',function(){[].forEach.call(document.querySelectorAll('.col'),function(x){x.classList.toggle('active',x===c)})})});</script></body>`;
const browser = await launch();
try {
  const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await live.goto('https://site.test/'); await sleep(200);
  // Where an earlier step of the capture left it: mid-window, over the middle column.
  await live.mouse.move(720, 250); await sleep(200);
  assert.equal(await live.evaluate(() => document.querySelector('.col.active').id), 'c1', 'the made-up page answers the pointer');
  await widthSizes(live, 'desktop');
  const tabled = await live.evaluate(() => [...document.querySelectorAll('.col[data-pv-ws]')].filter((e) => /active/.test(e.getAttribute('data-pv-ws'))).map((e) => e.id));
  assert.deepEqual(tabled, [], `no column's "active" is written down as following the window (${tabled})`);
  console.log('width pointer parked: ok');
} finally { await browser.close(); }
