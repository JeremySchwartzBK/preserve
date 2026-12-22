// A row that moves on by itself is saved back on its first slide, so what the site keeps in step with it (the lit
// dot) is saved in step with where the copy's row starts. Opro Mouthguards, 2026-12-22. The page is given time to
// come round by itself; a row that never does stops the wait at its limit.
// Usage: node test-capture-rows-home.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { rowsHome } = await import('./capture.mjs');
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<body style="margin:0"><div id="row" style="display:flex;overflow:hidden;width:800px" data-pv-scr='{"id":0,"auto":500}'>
    <div style="flex:0 0 800px;height:200px">1</div><div style="flex:0 0 800px;height:200px">2</div><div style="flex:0 0 800px;height:200px">3</div></div>
    <button class="d" aria-current="true"></button><button class="d"></button><button class="d"></button>
    <script>var i=0,stop=0,ds=document.querySelectorAll('.d');setInterval(function(){if(stop)return;i=(i+1)%3;row.scrollLeft=i*800;ds.forEach(function(d,k){k===i?d.setAttribute('aria-current','true'):d.removeAttribute('aria-current')})},500)</script></body>`);
  const lit = () => page.evaluate(() => [Math.round(row.scrollLeft), [...document.querySelectorAll('.d')].findIndex((d) => d.hasAttribute('aria-current'))]);
  for (let t = 0; t < 40 && (await lit())[0] === 0; t++) await sleep(50);
  assert.notEqual((await lit())[0], 0, 'the row has moved on');
  const ms = await rowsHome(page);
  assert.deepEqual(await lit(), [0, 0], 'back on its first slide with the first dot lit');
  assert.ok(ms > 0 && ms < 2600, 'within one round: ' + ms);
  assert.equal(await rowsHome(page), 0, 'already home: no wait');
  await page.evaluate(() => { stop = 1; row.scrollLeft = 800; });
  const cap = await rowsHome(page, { maxMs: 1200 });
  assert.ok(cap >= 1100 && cap < 2500, 'a row that never comes round stops the wait at its limit: ' + cap);
  console.log('rows home: ok');
} finally { await browser.close(); }
