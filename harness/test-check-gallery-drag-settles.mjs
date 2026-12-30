// A grid whose tiles fade back slowly after the pointer leaves does not drag: the check looked 200 ms after its drag,
// while the tiles were still fading, saw a changed picture and called that "drags" on the live page, which held a
// good copy (spot check 3, 2026-12-17, gap row 250). The check now looks once the picture has stopped changing.
// A row that really follows the drag still reads as dragging. Made-up pages.
// Usage: node test-check-gallery-drag-settles.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
const was = process.env.PRESERVE_PLATFORM;
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { probeGalleries } = await import('./check.mjs');

const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#fff"/></svg>');
const page = (drags) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shop</title><style>body{margin:0}
.carousel{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none}.card{flex:0 0 300px;height:300px;background:#246;transition:background-color 1s linear;user-select:none}
.card:hover{background:#fc3;transition:none}</style>
<div style="height:120px"></div><div class="shopify-section" id="shopify-section-template--1__row"><div class="carousel">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div class="card"><img src="${PIC}" width="60" height="60" draggable="false">card ${i}</div>`).join('')}</div></div>
<div style="height:1200px"></div>${drags ? `<script>var c=document.querySelector('.carousel'),x0=null,s0=0;c.addEventListener('mousedown',function(e){x0=e.clientX;s0=c.scrollLeft;e.preventDefault()});
addEventListener('mousemove',function(e){if(x0!==null)c.scrollLeft=s0-(e.clientX-x0)});addEventListener('mouseup',function(){x0=null})</script>` : ''}`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/gone' ? page(true).replace('</script>', ';c.style.paddingBottom="60px";var once=0;setTimeout(function(){},0);addEventListener("scroll",function(){if(!once){once=1;setTimeout(function(){scrollTo(0,c.getBoundingClientRect().bottom+scrollY-40)},2000)}});scrollTo(0,30)</script>') : page(q.url === '/drags')); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}/`;
try {
  const grid = await probeGalleries(b, u, 'desktop');
  assert.equal(grid.length, 1, JSON.stringify(grid));
  assert.equal(grid[0].drag, 'fail', 'tiles still fading after the pointer left are not a drag: ' + JSON.stringify(grid[0]));
  const row = await probeGalleries(b, u + 'drags', 'desktop');
  assert.equal(row[0]?.drag, 'pass', 'a row that follows the drag still reads as dragging: ' + JSON.stringify(row[0]));
  // A row the page has carried off by the time it is dragged is brought back first (Dos Foxes, 2026-12-30).
  const gone = await probeGalleries(b, u + 'gone', 'desktop'); assert.equal(gone[0]?.drag, 'pass', 'brought back and dragged: ' + JSON.stringify(gone[0]));
  process.env.PRESERVE_OFF = 'dragInView'; const lost = await probeGalleries(b, u + 'gone', 'desktop'); delete process.env.PRESERVE_OFF;
  assert.notEqual(lost[0]?.drag, 'pass', 'rule off: its last strip shows nothing of the drag: ' + JSON.stringify(lost[0]));
  console.log('check gallery drag settles: ok');
} finally { if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await b.close(); srv.close(); }
process.exit(0);
