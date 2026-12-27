// A menu made in Webflow's Interactions panel whose items each bring their own card to the front: every item starts
// its interaction on a press and nothing undoes it but a press on another item (no "second click" in Webflow's list).
// Tried one by one, each press changed a fifth of the window with nothing found to put it back, so all but the
// resting item were left out as "opens over the page and does not close" and the menu did nothing in the copy
// (think-e.be's Technological / Social / Regulatory menu, second Webflow clean test, 2026-12-26). Such parts, side by
// side under one parent with one class name, are now one set: a press on the resting one undoes the others. Parts
// that carry a second click (they shut themselves) are not grouped. PRESERVE_OFF=ix2Sets
// Usage: node test-acts-ix2-sets.mjs   (needs Playwright's Chromium)
process.env.PRESERVE_PLATFORMS = 'webflow'; process.env.PRESERVE_PLATFORM = 'webflow';
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:300px;background:#eee}
.row{display:flex;margin:20px 40px} .menu{width:300px} .item{height:60px;margin:6px 0;background:#dde;cursor:pointer} .item.on{background:#447;color:#fff}
.cards{position:relative;width:700px;height:300px;margin-left:40px} .card{position:absolute;inset:0;display:none;color:#fff} .card.on{display:block}
.c1{background:#a33}.c2{background:#3a3}.c3{background:#33a}
.fold{width:900px;margin:8px 40px;background:#edd;cursor:pointer} .fold .in{display:none;height:160px;background:#b84} .fold.open .in{display:block}
</style></head><body><div class="top">Top</div>
<div class="row"><div class="menu"><div class="item on" data-w-id="m1">Technological</div><div class="item" data-w-id="m2">Social</div><div class="item" data-w-id="m3">Regulatory</div></div>
<div class="cards"><div class="card c1 on">One</div><div class="card c2">Two</div><div class="card c3">Three</div></div></div>
<div class="fold" data-w-id="f1"><div style="height:50px">Question one</div><div class="in">Answer</div></div><div class="fold" data-w-id="f2"><div style="height:50px">Question two</div><div class="in">Answer</div></div>
<div style="height:500px"></div>
<script>
var EV = {}; ['m1', 'm2', 'm3'].forEach(function (id, i) { EV['e' + i] = { eventTypeId: 'MOUSE_CLICK', mediaQueries: ['main', 'medium', 'small', 'tiny'], target: { id: id, appliesTo: 'ELEMENT' }, targets: [{ id: id, appliesTo: 'ELEMENT' }] }; });
['f1', 'f2'].forEach(function (id, i) { ['MOUSE_CLICK', 'MOUSE_SECOND_CLICK'].forEach(function (ty, j) { EV['f' + i + j] = { eventTypeId: ty, mediaQueries: ['main', 'medium', 'small', 'tiny'], target: { id: id, appliesTo: 'ELEMENT' }, targets: [{ id: id, appliesTo: 'ELEMENT' }] }; }); });
window.Webflow = { require: function (n) { if (n !== 'ix2') throw new Error('no ' + n); return { store: { getState: function () { return { ixData: { events: EV } }; } } }; } };
document.addEventListener('click', function (e) { var it = e.target.closest('.item'), f = e.target.closest('.fold');
  if (it) { var all = [].slice.call(document.querySelectorAll('.item')), i = all.indexOf(it); all.forEach(function (x, j) { x.classList.toggle('on', j === i); }); [].forEach.call(document.querySelectorAll('.card'), function (c, j) { c.classList.toggle('on', j === i); }); }
  if (f) f.classList.toggle('open'); });
</script></body></html>`;

const browser = await launch();
const record = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'ix2Sets'; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop');
  const end = await page.evaluate(() => ({ on: [...document.querySelectorAll('.item')].map((e) => +e.classList.contains('on')).join(''), open: document.querySelectorAll('.fold.open').length }));
  await ctx.close(); return { rec, end };
};
try {
  const { rec, end } = await record(false);
  const items = rec.states.filter((s) => s.k === 'c' && s.what === 'div.item');
  assert.equal(items.reduce((n, x) => n + x.triggers, 0), 2, 'both other menu items are kept: ' + JSON.stringify(rec));
  assert.ok(items.every((s) => s.u && s.u.set != null), 'as members of one set: ' + JSON.stringify(items));
  const folds = rec.states.filter((s) => s.k === 'c' && /^div\.fold/.test(s.what));
  assert.ok(folds.length >= 1 && folds.every((s) => !s.u || s.u.set == null), 'parts that shut on a second press are not a set: ' + JSON.stringify(folds));
  assert.deepEqual(end, { on: '100', open: 0 }, 'the page is left as it was');
  const old = await record(true);
  assert.ok(old.rec.states.filter((s) => s.k === 'c' && s.what === 'div.item').reduce((n, x) => n + x.triggers, 0) < 2, 'with the rule off the items are left out (the test sees the difference): ' + JSON.stringify(old.rec));
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
console.log('ok: Webflow press triggers side by side that nothing undoes are one set');
process.exit(0);
