// A notice that opens some seconds after the live page was prepared is left out too, on sites that aren't Squarespace
// (Teale, clean test of never-seen Webflow sites, 2026-12-23: a consent service's box opened five to eight seconds in,
// after the one marking, stood in every later look at the live page, and the copy was held for parts that "show up as
// you scroll on the live page"). hideOverlays repeats the marking for twenty seconds. With the switch off, and on
// Squarespace, a late layer stays as before. Made-up page. Usage: node test-hide-overlays-late.mjs
import assert from 'node:assert/strict';
import http from 'node:http';

const html = `<!doctype html><body style="margin:0"><main><section id="hero" style="height:1500px;background:#0a0"><h1>Welcome</h1></section></main>
<script>setTimeout(function(){document.body.insertAdjacentHTML('beforeend','<div id="layer" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999"><div style="margin:120px auto;width:420px;height:300px;background:#fff"><h2>Join our list</h2><input type="email"><button>Sign up</button><button aria-label="Close">×</button></div></div>')},2500)</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const url = `http://127.0.0.1:${srv.address().port}/`;
const run = async ({ platform = 'webflow', off = '' }) => {
  process.env.PRESERVE_PLATFORM = platform; process.env.PRESERVE_OFF = off;
  const { launch, hideOverlays, sleep } = await import('./lib.mjs');
  const b = await launch();
  try {
    const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
    await page.goto(url);
    await hideOverlays(page);
    assert.equal(await page.evaluate(() => !!document.getElementById('layer')), false, 'the layer is not there yet when the page is prepared');
    await sleep(5500);
    return await page.evaluate(() => { const e = document.getElementById('layer'); return !!e && getComputedStyle(e).display !== 'none'; });
  } finally { await b.close(); }
};
assert.equal(await run({}), false, 'a layer that opened later is hidden');
assert.equal(await run({ off: 'lateOverlays' }), true, 'with the switch off it stays');
assert.equal(await run({ platform: 'squarespace' }), true, 'Squarespace is left as it was');
srv.close();
console.log('late overlays: ok');
process.exit(0);
