// A product card whose photo follows the pointer (hover-scrub.mjs): the recorder notes where the card's picture strip
// goes as the pointer crosses it, a second card of the same kind takes the same places, a card that only holds still
// pictures is left alone, and in the copy (no page script, our player) the strip goes to the same pictures and back.
// Usage: node test-hover-scrub.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { recordHoverScrub, HOVER_SCRUB_SCRIPT } = await import('./hover-scrub.mjs');
const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="teal"/></svg>');
const card = (cls) => `<div class="card ${cls}"><div class="view"><div class="strip" style="transform:translateX(0%)">${[0, 1, 2, 3].map(() => `<div class="cell"><img draggable="false" src="${pic}"></div>`).join('')}</div></div><p>Boot</p></div>`;
const css = '<style>body{margin:0;height:2600px}.row{display:flex;gap:20px;margin:1200px 40px}.card{width:300px}.view{width:300px;height:300px;overflow:hidden}.strip{display:flex;transition:transform .2s}.cell{flex:0 0 100%}.cell img{width:300px;height:300px;display:block}</style>';
const js = `<script>document.querySelectorAll('.follow').forEach(function(c){var v=c.querySelector('.view'),s=c.querySelector('.strip'),x0=null;function go(n){s.style.transform='translateX('+(-100*n)+'%)'}
v.addEventListener('mousemove',function(e){var r=v.getBoundingClientRect();go(Math.min(3,Math.floor((e.clientX-r.left)/r.width*4)))});v.addEventListener('mouseleave',function(){go(0)});
v.addEventListener('mousedown',function(e){x0=e.clientX});v.addEventListener('mouseup',function(e){if(x0-e.clientX>60)go(3)})})</script>`;
const page = (tail) => `<!doctype html><html><head>${css}</head><body><div class="row">${card('follow')}${card('follow')}${card('still')}</div>${tail}</body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(page(js)); await sleep(200);
  await p.evaluate(() => document.querySelectorAll('.strip').forEach((s, i) => s.setAttribute('data-pv-pf', i)));
  const out = await recordHoverScrub(p);
  assert.equal(out.kept, 2, 'both following cards are kept: ' + JSON.stringify(out));
  const marks = await p.evaluate(() => [...document.querySelectorAll('.strip')].map((s) => s.getAttribute('data-pv-hs')));
  assert.ok(marks[0] && marks[0] === marks[1] && marks[2] === null, 'the still card is left alone: ' + marks.join(' / '));
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.strip')].map((s) => s.hasAttribute('data-pv-pf'))), [false, false, true], 'a strip it keeps is not also a gliding part');
  const rec = JSON.parse(marks[0]); assert.equal(rec.b.length, 20);
  assert.deepEqual([rec.b[1], rec.b[7], rec.b[12], rec.b[18], rec.d], [0, -1, -2, -3, -3], marks[0]);
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.strip')].every((s) => s.style.transform === 'translateX(0%)') && !document.querySelector('[data-preserve-hs],#pv-hs-pass')), 'the page is left as it was');
  const c = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await c.setContent((await p.content()).replace(js, '').replace('</body>', HOVER_SCRUB_SCRIPT + '</body>')); await sleep(200);
  const at = () => c.evaluate(() => Math.round(document.querySelector('.cell').getBoundingClientRect().left - document.querySelector('.view').getBoundingClientRect().left));
  await c.evaluate(() => document.querySelector('.view').scrollIntoView({ block: 'center' }));
  const r = await c.evaluate(() => { const q = document.querySelector('.view').getBoundingClientRect(); return { x: q.left, y: q.top + 150 }; });
  for (const [x, want] of [[30, 0], [110, -300], [290, -900], [170, -600]]) { await c.mouse.move(r.x + x, r.y, { steps: 3 }); await sleep(600); assert.equal(await at(), want, `the pointer ${x} px across`); }
  await c.mouse.move(r.x + 220, r.y); await c.mouse.down(); await c.mouse.move(r.x + 80, r.y, { steps: 6 }); await c.mouse.up(); await sleep(600);
  assert.equal(await at(), -900, 'a drag to the left leaves it where the live one does');
  await c.mouse.move(5, 5); await sleep(600); assert.equal(await at(), 0, 'back once the pointer leaves');
  process.env.PRESERVE_OFF = 'hoverScrub'; assert.equal((await recordHoverScrub(p)).kept, 0, 'the rule off'); delete process.env.PRESERVE_OFF;
  delete process.env.PRESERVE_PLATFORM; assert.equal((await recordHoverScrub(p)).kept, 0, 'not on Squarespace');
  console.log('hover scrub: ok');
} finally { await b.close(); }
