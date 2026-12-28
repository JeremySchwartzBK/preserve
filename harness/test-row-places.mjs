// A row the store's script opens further along than its start opens there in the copy, at any window width, and is the
// visitor's from the first touch (Rawls' row of films, Shopify held-back run 2, 2026-12-27).
// Usage: node test-row-places.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { noteRowPlaces, markRowPlaces, ROW_PLACES_SCRIPT } from './row-places.mjs';

process.env.PRESERVE_PLATFORM = 'shopify';
const row = (id, n, w) => `<div class="row" id="${id}"><div class="in">${Array.from({ length: n }, (_, i) => `<div class="card" style="width:${w}px">Film ${i}</div>`).join('')}</div></div>`;
const CSS = '<style>body{margin:0;height:2000px}.row{overflow-x:auto;margin:20px 15px;scroll-behavior:smooth}.in{display:flex;gap:12px;width:max-content}.card{flex:none;height:120px;background:#ccc}.lit{background:#f80}</style>';
const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width">${CSS}</head><body>${row('mid', 9, 156)}${row('edge', 9, 200)}${row('plain', 9, 156)}
<script>const m=document.getElementById('mid'),K=[...m.querySelectorAll('.card')];const light=()=>{const c=m.getBoundingClientRect().left+m.clientWidth/2;K.forEach(k=>{const r=k.getBoundingClientRect();k.classList.toggle('lit',Math.abs(r.left+r.width/2-c)<40)})};
m.addEventListener('scroll',light);m.scrollTo({left:K[1].offsetLeft-15+78-m.clientWidth/2,behavior:'instant'});light();document.getElementById('edge').scrollTo({left:212,behavior:'instant'})</script></body></html>`;

const b = await launch();
try {
  const save = async (off) => {
    process.env.PRESERVE_OFF = off; const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.setContent(SITE); await sleep(200);
    const n = await noteRowPlaces(p);
    // The capture's own passes move the rows about.
    await p.evaluate(() => { for (const e of document.querySelectorAll('.row')) e.scrollTo({ left: 700, behavior: 'instant' }); }); await sleep(200);
    await markRowPlaces(p);
    const html = await p.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
    await p.close(); delete process.env.PRESERVE_OFF; return { n, html };
  };
  const { n, html } = await save('');
  assert.equal(n, 2, 'the row that opens at its start is not noted');
  assert.match(html, /card lit"[^>]*>Film 1</, 'the store has lit the film it opens on');
  const off = await save('rowPlaces'); assert.ok(!off.html.includes('data-pv-row-at'), 'rule off: nothing is noted');
  for (const width of [390, 430]) {
    const p = await b.newPage({ viewport: { width, height: 844 } });
    await p.setContent(html.replace('</body>', ROW_PLACES_SCRIPT + '</body>')); await sleep(100);
    const at = () => p.evaluate(() => { const r = (id, i) => { const b = document.getElementById(id).getBoundingClientRect(), k = document.querySelectorAll('#' + id + ' .card')[i].getBoundingClientRect(); return [Math.round(k.left + k.width / 2 - b.left - b.width / 2), Math.round(k.left - b.left)]; }; return { mid: r('mid', 1)[0], edge: r('edge', 1)[1], plain: r('plain', 0)[1] }; });
    assert.deepEqual(await at(), { mid: 0, edge: 0, plain: 0 }, 'each row opens where the live one does, ' + width + ' wide');
    await p.mouse.move(200, 80); await p.mouse.wheel(300, 0); await sleep(900);
    assert.ok((await at()).mid < -100, 'and moves with the visitor');
    await p.close();
  }
  console.log('row places: ok');
} finally { await b.close(); }
