// Two rounds on one page, each on its own clock (My Ubiquity, Webflow round f5, 2026-12-23: a first screen that
// changes its picture every 5 s and a list further down that opens its next item every 10 s). Read as one round the
// page never came back the same within the watch, nothing was kept, and the copy stood still in both places.
// 1. The recorder reads a round for each place: three pictures a second apart, and a list of two items 1.7 s apart
//    whose panels are shown and hidden by their own style. With the rule off they are not told apart.
// 2. The build puts each round's parts on that round's saved stop.
// 3. The copy runs both clocks, and the root names each round's stop on its own attribute.
// Usage: node test-timed-parts-rounds.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { timedPartsArm, timedParts, TP_SKIP, TPARTS_SCRIPT } from './timed-parts.mjs';
import { settleTimedParts } from './build.mjs';

// Every part is put on one agreed stop, the saved one here. That a row in order opens on its first slide instead is
// tested in test-width-one-driver.mjs.
process.env.PRESERVE_OFF = 'roundFromFirst';

const live = `<!doctype html><html><head><style>.pic{position:absolute;left:0;top:0;width:200px;height:100px;opacity:0}.pic.is-on{opacity:1}
.hero{position:relative;height:120px}.dt{color:#444}.dt.open{color:#c00}</style></head><body><main>
<section class="hero"><div class="pic is-on" style="background:#c33"></div><div class="pic" style="background:#3c3"></div><div class="pic" style="background:#33c"></div></section>
<section class="text"><p>Words that never change.</p></section>
<section class="list"><div class="dt open">First</div><div class="dd">First answer</div><div class="dt">Second</div><div class="dd" style="display:none">Second answer</div></section>
</main>
<script>var i=0,P=document.querySelectorAll('.pic');setInterval(function(){P[i].classList.remove('is-on');i=(i+1)%3;P[i].classList.add('is-on')},1000);
var j=0,T=document.querySelectorAll('.dt'),D=document.querySelectorAll('.dd');setInterval(function(){T[j].classList.remove('open');D[j].style.display='none';j=(j+1)%2;T[j].classList.add('open');D[j].style.display=''},1700);</script>
</body></html>`;
const mark = (o) => JSON.stringify(o).replace(/'/g, '&#39;');
const copy = `<!doctype html><html data-pv-tparts='${mark({ n: 3, dt: [800, 800, 800], cur: 0, more: [{ n: 2, dt: [1300, 1300], cur: 1 }] })}'><head><style>.u1{opacity:1}.u2,.u3{opacity:0}
:where(html[data-pv-tps="1"]) .u1{opacity:0}:where(html[data-pv-tps="1"]) .u2{opacity:1}:where(html[data-pv-tps="2"]) .u1{opacity:0}:where(html[data-pv-tps="2"]) .u3{opacity:1}
.u4{color:rgb(68,68,68)}.u5{color:rgb(204,0,0)}:where(html[data-pv-tps1="0"]) .u4{color:rgb(204,0,0)}:where(html[data-pv-tps1="0"]) .u5{color:rgb(68,68,68)}</style></head><body>
<div class="pic is-on u1" data-pv-tp='${mark({ v: ['is-on'], s: [['is-on'], [], []] })}'></div><div class="pic u2" data-pv-tp='${mark({ v: ['is-on'], s: [[], ['is-on'], []] })}'></div><div class="pic u3" data-pv-tp='${mark({ v: ['is-on'], s: [[], [], ['is-on']] })}'></div>
<div class="dt u4" data-pv-tp='${mark({ v: ['open'], s: [['open'], []], g: 1 })}'>First</div><div class="dd" id="d1" style="display:none" data-pv-tp='${mark({ v: [], s: [[], []], d: ['', 'none'], g: 1 })}'>First answer</div>
<div class="dt open u5" data-pv-tp='${mark({ v: ['open'], s: [[], ['open']], g: 1 })}'>Second</div><div class="dd" id="d2" data-pv-tp='${mark({ v: [], s: [[], []], d: ['none', ''], g: 1 })}'>Second answer</div>
${TPARTS_SCRIPT}</body></html>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.startsWith('/copy') ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  // 1. The recorder: nothing with the rule off, both rounds with it on.
  const p0 = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p0.goto(base + '/live', { waitUntil: 'load' }); await p0.evaluate(timedPartsArm, TP_SKIP); await p0.waitForTimeout(2500);
  const off = await timedParts(p0, { quietMs: 2000, maxMs: 12000, moreMs: 0, several: false });
  assert.ok(off.found < 2 && !off.rounds, 'with the rule off the page is read as one round or none: ' + JSON.stringify(off)); await p0.close();
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto(base + '/live', { waitUntil: 'load' }); await p.evaluate(timedPartsArm, TP_SKIP); await p.waitForTimeout(2500);
  const got = await timedParts(p, { quietMs: 2000, maxMs: 25000 });
  assert.equal(got.found, 2, JSON.stringify(got));
  const m = await p.evaluate(() => ({ root: JSON.parse(document.documentElement.getAttribute('data-pv-tparts')), pics: [...document.querySelectorAll('.pic')].map((e) => JSON.parse(e.getAttribute('data-pv-tp'))), dt: [...document.querySelectorAll('.dt')].map((e) => JSON.parse(e.getAttribute('data-pv-tp'))), dd: [...document.querySelectorAll('.dd')].map((e) => JSON.parse(e.getAttribute('data-pv-tp'))), still: document.querySelector('.text p').hasAttribute('data-pv-tp') }));
  assert.ok(m.root.n === 3 && m.root.dt.every((d) => Math.abs(d - 1000) <= 100), 'the pictures: three stops a second apart: ' + JSON.stringify(m.root));
  assert.ok(m.root.more.length === 1 && m.root.more[0].n === 2 && m.root.more[0].dt.every((d) => Math.abs(d - 1700) <= 100), 'the list: two stops 1.7 s apart: ' + JSON.stringify(m.root.more));
  assert.ok(m.pics.every((x) => !x.g && x.s.length === 3) && m.dt.every((x) => x.g === 1 && x.s.length === 2) && m.dd.every((x) => x.g === 1 && x.d && x.d.length === 2), 'each part says which round it is in');
  for (let k = 0; k < 2; k++) { assert.equal(m.dt.filter((x) => x.s[k].includes('open')).length, 1, 'one item open at each stop'); assert.equal(m.dd.filter((x) => x.d[k] === '').length, 1, 'and one panel shown'); }
  assert.ok(!m.still, 'words that never change are not marked');

  // 2. The build: each part on its own round's saved stop.
  const $ = cheerio.load(await p.content()); await p.close();
  const cur0 = m.root.cur, cur1 = m.root.more[0].cur;
  $('.pic').removeClass('is-on').eq((cur0 + 1) % 3).addClass('is-on'); $('.dt').removeClass('open'); $('.dd').attr('style', 'display:none');
  // (A turn that came as the page was scrolled is not tied to the scroll too; Glacier, 2026-12-29.)
  const spied = (v) => { const q = cheerio.load($.html()); q('.pic').eq(0).attr('data-pv-spy', JSON.stringify({ v, s0: [], b: [] })); process.env.PRESERVE_PLATFORM = 'shopify'; settleTimedParts(q); delete process.env.PRESERVE_PLATFORM; return !!q('.pic').eq(0).attr('data-pv-spy'); };
  assert.equal(spied(['is-on', '[aria-hidden=true]']), false, 'the scroll mark that only repeats the round goes'); assert.equal(spied(['is-on', 'stuck']), true, 'one that does more stays');
  assert.equal(settleTimedParts($), 7);
  assert.equal($('.pic.is-on').length, 1); assert.ok(JSON.parse($('.pic.is-on').attr('data-pv-tp')).s[cur0].includes('is-on'), 'the picture of the first round\'s saved stop');
  assert.equal($('.dt.open').length, 1); assert.ok(JSON.parse($('.dt.open').attr('data-pv-tp')).s[cur1].includes('open'), 'the item of the second round\'s saved stop');
  assert.equal($('.dd').filter((_, e) => !/display\s*:\s*none/.test($(e).attr('style') || '')).length, 1, 'and its panel shown');

  // 3. The copy: two clocks, each stop named on its own attribute.
  const q = await b.newPage({ viewport: { width: 900, height: 600 } });
  await q.goto(base + '/copy', { waitUntil: 'load' });
  const read = () => q.evaluate(() => ({ a: document.documentElement.getAttribute('data-pv-tps'), b: document.documentElement.getAttribute('data-pv-tps1'), on: [...document.querySelectorAll('.pic')].map((e) => +getComputedStyle(e).opacity), red: [...document.querySelectorAll('.dt')].map((e) => getComputedStyle(e).color === 'rgb(204, 0, 0)'), shown: [...document.querySelectorAll('.dd')].map((e) => getComputedStyle(e).display !== 'none') }));
  const s0 = await read(); assert.deepEqual(s0, { a: null, b: null, on: [1, 0, 0], red: [false, true], shown: [false, true] }, 'opens on both saved stops: ' + JSON.stringify(s0));
  await q.waitForTimeout(1050); const s1 = await read();
  assert.deepEqual(s1, { a: '1', b: null, on: [0, 1, 0], red: [false, true], shown: [false, true] }, 'the first round moves on by itself: ' + JSON.stringify(s1));
  await q.waitForTimeout(500); const s2 = await read();
  assert.deepEqual([s2.b, s2.red, s2.shown], ['0', [true, false], [true, false]], 'then the second, on its own clock: ' + JSON.stringify(s2));
  const r = await b.newPage(); await r.addInitScript(() => { window.__pvStill = true; }); await r.goto(base + '/copy', { waitUntil: 'load' }); await r.waitForTimeout(1500);
  assert.deepEqual(await r.evaluate(() => [document.documentElement.getAttribute('data-pv-tps'), document.documentElement.getAttribute('data-pv-tps1')]), [null, null], 'still while read by our tools');
} finally { await b.close(); srv.close(); }
console.log('ok: two rounds on one page each go round on their own clock');
process.exit(0);
