// Cards kept out of sight both ways, see-through and visibility hidden, until a script brings them in one after
// another as their row reaches the window (a theme's <motion-list>): the recorder passed over anything with
// visibility hidden, and over anything inside a carousel of ours, so the copy's cards were simply there (SoccerMaxx,
// thirteen entrances, Shopify working set 2026-12-22). Other platforms for now.
// Usage: node test-reveal-hidden-both.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');
const live = (row, short) => `<!doctype html><style>body{margin:0}.gap{height:1500px}#list{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;padding:20px}
.card{height:${short ? 28 : 300}px;background:#246;opacity:${short ? 0.01 : 0};visibility:hidden}#menu{position:absolute;top:1200px;left:0;width:300px;height:200px;opacity:0;visibility:hidden}</style>
<div class="gap"></div><div id="menu">closed menu</div><div id="list"${row ? ` data-pv-gal='{"id":0,"auto":0}'` : ''}>${'<div class="card"></div>'.repeat(4)}</div><div class="gap"></div>
<script>var done=0;new IntersectionObserver(function(es){if(done||!es.some(function(e){return e.isIntersecting}))return;done=1;
[].forEach.call(document.querySelectorAll('.card'),function(c,i){c.style.visibility='visible';c.animate([{opacity:0,transform:'translateY(30px)'},{opacity:1,transform:'none'}],{duration:500,delay:i*100,fill:'both',easing:'ease'});c.style.opacity='1'})}).observe(document.getElementById('list'))</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live(q.url === '/row', q.url === '/short')); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const run = async (u) => { const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.goto(`http://127.0.0.1:${srv.address().port}${u}`, { waitUntil: 'load' }); await sleep(500);
    await scrollReveals(page); const rec = await page.evaluate(() => [[...document.querySelectorAll('.card')].map((e) => e.getAttribute('data-pv-reveal')), document.getElementById('menu').getAttribute('data-pv-reveal')]); await page.close(); return rec; };
  for (const u of ['/', '/row']) {
    const [cards, menu] = await run(u);
    assert.ok(cards.every(Boolean), u + ': every card is kept: ' + JSON.stringify(cards).slice(0, 200));
    const r = cards.map((c) => JSON.parse(c));
    assert.ok(r[0].a[0].d === 500 && +r[0].a[0].k[0].opacity === 0, u + ': with the fade the browser ran: ' + JSON.stringify(r[0]).slice(0, 200));
    assert.ok(r[3].a[0].dl === 300, u + ': one after another: ' + r.map((x) => x.a[0].dl));
    assert.equal(menu, null, u + ': a closed menu that never opens is not an entrance');
  }
  // A short part that rests almost, not fully, see-through (a theme's "fade-up" heading: opacity 0.01, 26 to 32 px
  // tall; Glacier PC Gaming, seven headings and labels simply there in the copy, 2026-12-23) is looked at too.
  assert.ok((await run('/short'))[0].every(Boolean), 'short, nearly see-through parts are kept');
  process.env.PRESERVE_OFF = 'revealHiddenToo';
  assert.ok((await run('/'))[0].every((c) => !c), 'rule off: passed over as before');
  console.log('reveal hidden both ways: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
