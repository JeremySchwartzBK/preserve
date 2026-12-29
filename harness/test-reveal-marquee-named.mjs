// A class name that only has the word "marquee" in it does not make a part one of our moving strips: a theme's
// product cards are "product-block--marquee-on-hover" (the name scrolls under the pointer), and the entrance recorder
// passed every card over, so the cards were simply there in the copy where the live ones fade up as the page reaches
// them (Aruwant's product rows, Shopify working set 2026-12-23). A real marquee is still left alone. Other platforms.
// A box whose class starts with the word but holds a plain grid no wider than itself is no strip either (Ecostrong's
// "marquee-scrolling__option" around its product cards, 2026-12-27).
// Usage: node test-reveal-marquee-named.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');
const live = (row, box, many) => `<!doctype html><style>body{margin:0}.gap{height:1500px}#list{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;padding:20px}
.card{height:300px;background:#246;opacity:0;transform:translateY(15px);transition:opacity .5s,transform .5s}.card.in{opacity:1;transform:none}
@keyframes run{to{transform:translateX(-50%)}}.marquee{overflow:hidden;height:60px}.strip{display:flex;width:200%;animation:run 8s linear infinite}.strip span{flex:1;opacity:0}
.band--marquee-b{height:60px}.band--marquee-b i{display:block;opacity:0;animation:run 8s linear infinite}</style>
<div class="gap"></div>${many ? `<div class="names" style="transform:translateY(1px)">${'<span style="display:inline-block;transform:translateY(9px)">letter</span>'.repeat(330)}</div>` : ''}<div${box ? ' class="marquee-scrolling__option"' : ''}><div id="list"${row ? ` data-pv-gal='{"id":0,"auto":0}'` : ''}>${'<div class="card card--marquee-on-hover"></div>'.repeat(4)}</div></div>
<div class="marquee"><div class="strip"><span id="a">one</span><span>two</span></div></div><div class="band--marquee-b"><i id="b">three</i></div><div class="gap"></div>
<script>new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)e.target.classList.add('in')})}).observe(document.querySelector('.card'));
new IntersectionObserver(function(es){if(es.some(function(e){return e.isIntersecting}))[].forEach.call(document.querySelectorAll('.card'),function(c,i){setTimeout(function(){c.classList.add('in')},i*60)})}).observe(document.getElementById('list'))</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live(q.url === '/row', q.url === '/box', q.url === '/many')); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const run = async (u) => { const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await page.goto(`http://127.0.0.1:${srv.address().port}${u}`, { waitUntil: 'load' }); await sleep(500);
    await scrollReveals(page); const rec = await page.evaluate(() => [[...document.querySelectorAll('.card')].map((e) => e.getAttribute('data-pv-reveal')), document.getElementById('a').getAttribute('data-pv-reveal'), document.getElementById('b').getAttribute('data-pv-reveal')]); await page.close(); return rec; };
  for (const u of ['/', '/row', '/box']) {
    const [cards, a, b] = await run(u);
    assert.ok(cards.every(Boolean), u + ': every card is kept: ' + JSON.stringify(cards).slice(0, 200));
    assert.equal(a, null, u + ': a part of a strip whose class starts with the word is left alone');
    assert.equal(b, null, u + ': so is one inside a part that runs without end');
  }
  // Hundreds of shifted letters higher up do not use up the places of the cards (Aruwant, 2026-12-28).
  assert.ok((await run('/many'))[0].every(Boolean), 'the cards are kept below hundreds of letters');
  process.env.PRESERVE_OFF = 'revealOuterFirst';
  assert.ok((await run('/many'))[0].every((c) => !c), 'rule off: the letters took all the places');
  process.env.PRESERVE_OFF = 'marqueeWide';
  assert.ok((await run('/box'))[0].every((c) => !c), 'rule off: cards in a box named like a strip are passed over as before');
  process.env.PRESERVE_OFF = 'marqueeNamed';
  assert.ok((await run('/'))[0].every((c) => !c), 'rule off: passed over as before');
  console.log('reveal marquee named: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
