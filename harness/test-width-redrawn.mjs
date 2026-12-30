// A grid its app draws afresh whenever the window changes size: the whole holder is replaced, with px sizes worked out
// anew written on the new holder and its cells. No element lived through two widths, so nothing was learned about how
// the grid follows the window, and it kept its 1270 px in a window 1024 wide where the live page gives it 994 (Misfit
// Panda's Instagram grid, Shopify held-back stores, 2026-12-22). A new part standing exactly where one that left the
// page stood carries on under its number, and the sizes are tabled by width. Usage: node test-width-redrawn.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { widthSizes, widthWaiters } = await import('./capture.mjs');

const SITE = `<!doctype html><body style="margin:0"><h2>On Instagram</h2><div id="app"></div><p>Words under the grid</p>
<script>function draw(){var a=document.getElementById('app'),w=Math.round(innerWidth*0.8),c=(w-8)/3;
a.innerHTML='<div class="grid" style="width: '+w+'px; height: unset;"><div class="wrap" style="display: grid; gap: 4px; grid-template-columns: repeat(3, 1fr);">'+[1,2,3,4,5,6].map(function(){return '<div class="cell" style="width: '+c+'px; height: '+c+'px; background: #a63;"></div>'}).join('')+'</div></div>'}
draw();var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(draw,150)});</script></body>`;
const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await live.goto('https://site.test/'); await sleep(300);
    await widthSizes(live, 'desktop');
    const out = await live.evaluate(() => { const g = document.querySelector('.grid'), c = document.querySelector('.cell'); const t = (e) => { try { return JSON.parse(e.getAttribute('data-pv-ws')); } catch { return null; } }; return { grid: t(g), cell: t(c), w: g.style.width, cells: document.querySelectorAll('.cell[data-pv-ws]').length }; });
    await live.close(); return out;
  };
  const a = await run();
  assert.equal(a.w, '1152px', 'the page is left as it stood at its own width');
  assert.ok(a.grid && a.grid.width, 'the holder\'s written width is tabled: ' + JSON.stringify(a.grid));
  const at = (T, w) => (T.find((r) => r[0] === w) || [])[1];
  assert.equal(at(a.grid.width, 1024), '819px', JSON.stringify(a.grid.width));
  assert.equal(at(a.grid.width, 2560), '2048px', JSON.stringify(a.grid.width));
  assert.equal(a.cells, 6, 'each cell is tabled');
  assert.ok(a.cell.width && a.cell.height, JSON.stringify(a.cell));
  const b = await run('widthsRedrawn');
  assert.ok(!b.grid, 'without the rule nothing is learned about a redrawn part');
  // A section for small windows only, unseen until a visitor comes to it (Almada, 2026-12-30), is saved in view; one a
  // button opens, and one the site never brings in, stay as they are.
  const w = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await w.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>body{margin:0}.s{height:800px}.wait{opacity:0}.wait.in{animation:f .4s forwards}@keyframes f{to{opacity:1}}@media(min-width:1100px){.small{display:none}}</style><div class="s">Top</div><div class="s">More</div><section id="a" class="s small wait">Small windows</section><section id="n" class="s small wait never">Never</section><dialog id="d" class="wait">Shut</dialog><script>new IntersectionObserver(function(L){L.forEach(function(x){if(x.isIntersecting&&!x.target.matches('.never'))x.target.classList.add('in')})}).observe(document.getElementById('a'))</script>` }));
  await w.goto('https://site.test/'); await sleep(300);
  assert.equal(await widthWaiters(w, 'desktop'), 1);
  assert.deepEqual(await w.evaluate(() => [innerWidth, ...['a', 'n', 'd'].map((i) => getComputedStyle(document.getElementById(i)).opacity)]), [1440, '1', '0', '0']);
  console.log('width redrawn: ok');
} finally { await browser.close(); }
