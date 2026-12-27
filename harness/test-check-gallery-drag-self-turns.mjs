// A slideshow that turns by itself in a way the probe's state watch does not see, and takes no drag: a turn falls into
// the drag and read as "drags" on the live page, so a copy that rightly stays put was held (De Bildung Academie's
// hero, a fade every six and a half seconds; gallery-drag-broken, Webflow working set, 2026-12-25). On the live page
// a drag that seemed to work on a gallery not seen playing is timed again with no drag, and a change then means the
// drag can't be judged. A row that really follows the drag and is otherwise still keeps reading as dragging.
// PRESERVE_OFF=dragStillWatch. Made-up pages. Usage: node test-check-gallery-drag-self-turns.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
const was = process.env.PRESERVE_PLATFORM;
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch } = await import('./lib.mjs');
const { probeGalleries } = await import('./check.mjs');

const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#fff"/></svg>');
// (The turn is a new backdrop colour every 1.1 s: nothing the state watch reads changes, the picture does.)
const turns = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hero</title><style>body{margin:0}.swiper{width:100%;height:400px;overflow:hidden}.swiper-wrapper{display:flex;height:100%}
.swiper-slide{flex:0 0 100%;height:100%;user-select:none}</style><div style="height:100px"></div>
<div class="swiper"><div class="swiper-wrapper" id="w" style="background:#123">${[1, 2, 3].map((i) => `<div class="swiper-slide"><img src="${PIC}" width="60" height="60" draggable="false">slide ${i}</div>`).join('')}</div></div>
<div style="height:1200px"></div><script>var k=0,C=['#123','#a31','#2a5','#35c','#b90','#808','#0aa'];setInterval(function(){k=(k+1)%C.length;document.getElementById('w').style.background=C[k]},1100)</script>`;
const drags = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Row</title><style>body{margin:0}.swiper{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none}
.swiper-slide{flex:0 0 300px;height:300px;background:#246;user-select:none}</style><div style="height:100px"></div>
<div class="swiper">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<div class="swiper-slide"><img src="${PIC}" width="60" height="60" draggable="false">card ${i}</div>`).join('')}</div>
<div style="height:1200px"></div><script>var c=document.querySelector('.swiper'),x0=null,s0=0;c.addEventListener('mousedown',function(e){x0=e.clientX;s0=c.scrollLeft;e.preventDefault()});
addEventListener('mousemove',function(e){if(x0!==null)c.scrollLeft=s0-(e.clientX-x0)});addEventListener('mouseup',function(){x0=null})</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/drags' ? drags : turns); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}/`;
try {
  const hero = await probeGalleries(b, u, 'desktop');
  assert.equal(hero.length, 1, JSON.stringify(hero));
  assert.ok(hero[0].drag === 'unknown' && hero[0].selfTurns, 'a turn of its own is not a drag: ' + JSON.stringify(hero[0]));
  const row = await probeGalleries(b, u + 'drags', 'desktop');
  assert.equal(row[0]?.drag, 'pass', 'a still row that follows the drag reads as dragging: ' + JSON.stringify(row[0]));
  process.env.PRESERVE_OFF = 'dragStillWatch';
  const old = await probeGalleries(b, u, 'desktop');
  assert.equal(old[0]?.drag, 'pass', 'with the rule off the turn reads as a drag: ' + JSON.stringify(old[0]));
  console.log('check gallery drag, self turns: ok');
} finally { delete process.env.PRESERVE_OFF; if (was) process.env.PRESERVE_PLATFORM = was; else delete process.env.PRESERVE_PLATFORM; await b.close(); srv.close(); }
process.exit(0);
