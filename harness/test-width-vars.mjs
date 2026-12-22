// A theme writes the window's width on the root as a style variable and sizes its wrappers from it, writing it again
// whenever the window changes. The copy kept the capture window's number and stayed 1440 wide in every window (Dash,
// Shopify held-back stores, 2026-12-22). Capture finds such a variable by its number following the window, and saves
// it as the browser's own unit for the window's width. A variable that only happens to hold the same number is left.
// Usage: node test-width-vars.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { markWidthVars, putWidthVars } = await import('./capture.mjs');
const SITE = `<!doctype html><html style="--fixed-width: 1440px; --gap: 20px"><body style="margin:0"><style>.wrapper{width:calc(var(--grid-perfect-width) / 12 * 12);height:100px;background:#ccc}.col{width:calc(var(--vw) * 50);height:50px;background:#888}</style>
<div class="wrapper"><div class="col"></div></div>
<script>function fit(){document.documentElement.style.setProperty('--grid-perfect-width',window.innerWidth+'px');document.documentElement.style.setProperty('--vw',(window.innerWidth/100)+'px')}fit();addEventListener('resize',fit);</script></body></html>`;
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await p.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await p.goto('https://site.test/'); await sleep(200);
  assert.equal(await markWidthVars(p), 2, 'both variables that follow the window are found');
  assert.equal(await p.evaluate(putWidthVars), 2);
  const st = await p.evaluate(() => { const s = document.documentElement.style; return [s.getPropertyValue('--grid-perfect-width'), s.getPropertyValue('--vw'), s.getPropertyValue('--fixed-width'), s.getPropertyValue('--gap')]; });
  assert.deepEqual(st.map((x) => x.trim()), ['100vw', '1vw', '1440px', '20px']);
  // The saved page, with the site's code gone, at another width.
  const html = (await p.content()).replace(/<script>[\s\S]*?<\/script>/, '');
  const q = await browser.newPage({ viewport: { width: 1024, height: 800 } });
  await q.setContent(html);
  assert.deepEqual(await q.evaluate(() => [document.querySelector('.wrapper').getBoundingClientRect().width, document.querySelector('.col').getBoundingClientRect().width]), [1024, 512], 'the copy follows its own window');
  console.log('width vars: ok');
} finally { await browser.close(); }
