// Parts a site's own code changes on a timer, round and round, go round in the copy (timed-parts.mjs). BetterPet's
// first screen (Webflow, 2026-12-22): every 4 s the code moves "is-active" along its pictures and writes the next
// word into the headline; with that code's class names gone from our stylesheet the copy stood still, and the code,
// kept, wrote each part's class afresh and took our stylesheet's name off it.
// 1. The recorder finds the round (three stops, a second each), the classes that vary and the words, and leaves out
//    a clock that is new every time and a part inside a slideshow.
// 2. The build puts every part on the saved stop and tells the owner's driver from other code.
// 3. The copy goes round: classes, words, the stop named on the root (none on the saved stop).
// Usage: node test-timed-parts.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { timedPartsArm, timedParts, TP_SKIP, tpSkip, TPARTS_SCRIPT } from './timed-parts.mjs';
import { settleTimedParts, drivesTimedParts } from './build.mjs';

// Every part is put on one agreed stop, the saved one here. That a row in order opens on its first slide instead is
// tested in test-width-one-driver.mjs.
process.env.PRESERVE_OFF = 'roundFromFirst';

const DRIVER = `var i=0,W=['One','Two','Three'],P=document.querySelectorAll('.pic'),w=document.querySelector('.word');
setInterval(function(){P[i].classList.remove('is-on');i=(i+1)%3;P[i].classList.add('is-on');w.className='word is-'+W[i].toLowerCase();w.textContent=W[i]},1000);`;
const live = `<!doctype html><html><head><style>.pic{position:absolute;left:0;top:60px;width:200px;height:100px;opacity:0}.pic.is-on{opacity:1}</style></head><body>
<h1>We are <span class="word is-one">One</span></h1>
<div class="pic is-on" style="background:#c33"></div><div class="pic" style="background:#3c3"></div><div class="pic" style="background:#33c"></div>
<p id="clock">0</p><div class="swiper"><b id="inslider" class="x">a</b></div>
<script>${DRIVER}</script>
<script>var n=0;setInterval(function(){document.getElementById('clock').textContent=String(++n);document.getElementById('inslider').classList.toggle('y')},700);</script>
</body></html>`;
const mark = (o) => JSON.stringify(o).replace(/'/g, '&#39;');
const copy = `<!doctype html><html data-pv-tparts='${mark({ n: 3, dt: [900, 900, 900], cur: 1 })}'><head><style>.u2,.u4{opacity:0}.u3{opacity:1}:where(html[data-pv-tps="2"]) .u3{opacity:0}:where(html[data-pv-tps="2"]) .u4{opacity:1}</style></head><body>
<h1>We are <span class="word is-two u1" data-pv-tp='${mark({ v: ['is-one', 'is-two', 'is-three'], s: [['is-one'], ['is-two'], ['is-three']], t: ['One', 'Two', 'Three'] })}'>Two</span></h1>
<div class="pic u2" data-pv-tp='${mark({ v: ['is-on'], s: [['is-on'], [], []] })}'></div><div class="pic is-on u3" data-pv-tp='${mark({ v: ['is-on'], s: [[], ['is-on'], []] })}'></div><div class="pic u4" data-pv-tp='${mark({ v: ['is-on'], s: [[], [], ['is-on']] })}'></div>
${TPARTS_SCRIPT}</body></html>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.startsWith('/copy') ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  // 1. The recorder.
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto(base + '/live', { waitUntil: 'load' }); await p.evaluate(timedPartsArm, TP_SKIP); await p.waitForTimeout(3200);
  const got = await timedParts(p, { quietMs: 3000, maxMs: 20000, ownTimes: !process.env.PV_TEST_BURST_TIMES });
  assert.equal(got.found, 1, JSON.stringify(got));
  assert.equal(got.stops, 3); assert.ok(got.dt.every((d) => Math.abs(d - 1000) <= 100), 'a second a stop: ' + got.dt);
  assert.equal(got.parts, 4, 'three pictures and the word'); assert.equal(got.words, 1);
  const marks = await p.evaluate(() => ({ word: JSON.parse(document.querySelector('.word').getAttribute('data-pv-tp')), pics: [...document.querySelectorAll('.pic')].map((e) => JSON.parse(e.getAttribute('data-pv-tp'))), clock: document.getElementById('clock').hasAttribute('data-pv-tp'), slider: document.getElementById('inslider').hasAttribute('data-pv-tp'), root: JSON.parse(document.documentElement.getAttribute('data-pv-tparts')) }));
  assert.deepEqual([...marks.word.v].sort(), ['is-one', 'is-three', 'is-two']);
  assert.equal(new Set(marks.word.t).size, 3, 'each stop has its word: ' + marks.word.t);
  marks.word.t.forEach((w, k) => assert.deepEqual(marks.word.s[k], ['is-' + w.toLowerCase()], 'the word and its class go together'));
  for (let k = 0; k < 3; k++) assert.equal(marks.pics.filter((x) => x.s[k].includes('is-on')).length, 1, 'one picture is on at each stop');
  assert.ok(!marks.clock, 'a clock that is new every time is no part of the round');
  assert.ok(!marks.slider, 'nor is a part inside a slideshow');
  assert.ok(marks.root.n === 3 && marks.root.cur >= 0 && marks.root.cur < 3);
  // A page where nothing repeats costs nothing.
  const p0 = await b.newPage(); await p0.setContent('<p>still</p>'); await p0.evaluate(timedPartsArm, TP_SKIP); await p0.waitForTimeout(400);
  const t0 = Date.now(), none = await timedParts(p0, { quietMs: 300 });
  assert.ok(none.found === 0 && Date.now() - t0 < 300, 'a still page is left at once: ' + JSON.stringify(none)); await p0.close();

  // 2. The build: caught mid-change (word of stop 0, picture of stop 2), every part is put on the saved stop.
  const html = await p.content(); await p.close();
  const $ = cheerio.load(html), root = JSON.parse($('html').attr('data-pv-tparts')), cur = root.cur;
  assert.ok(drivesTimedParts($, DRIVER), 'the code that goes round is known as the driver');
  assert.ok(!drivesTimedParts($, "document.querySelector('.menu').classList.add('is-on')"), 'code that names the class on another part is not');
  assert.ok(!drivesTimedParts($, "document.querySelector('.word').style.color='red'"), 'nor code that touches a part without what changes');
  const w = JSON.parse($('.word').attr('data-pv-tp'));
  $('.word').attr('class', 'word is-' + w.t[(cur + 1) % 3].toLowerCase()).text(w.t[(cur + 1) % 3]); $('.pic').removeClass('is-on').eq(0).addClass('is-on');
  assert.equal(settleTimedParts($), 4);
  assert.equal($('.word').text(), w.t[cur]); assert.ok($('.word').hasClass('is-' + w.t[cur].toLowerCase()) && $('.word').attr('class').split(/\s+/).filter((c) => /^is-/.test(c)).length === 1);
  assert.equal($('.pic.is-on').length, 1); assert.ok(JSON.parse($('.pic.is-on').attr('data-pv-tp')).s[cur].includes('is-on'), 'the picture of the saved stop is on');
  const $2 = cheerio.load(html); $2('.word').wrap('<div data-pv-gal="{}"></div>'); assert.equal(settleTimedParts($2), 0, 'a round that reaches inside a slideshow of ours is left to its player');
  assert.ok(!$2('[data-pv-tp]').length && !$2('html').attr('data-pv-tparts'), 'with no mark left');

  // 3. The copy goes round from the saved stop.
  const q = await b.newPage({ viewport: { width: 900, height: 600 } });
  await q.goto(base + '/copy', { waitUntil: 'load' });
  const read = () => q.evaluate(() => ({ tps: document.documentElement.getAttribute('data-pv-tps'), word: document.querySelector('.word').textContent, cls: document.querySelector('.word').className, on: [...document.querySelectorAll('.pic')].map((e) => +getComputedStyle(e).opacity) }));
  const s0 = await read(); assert.deepEqual([s0.tps, s0.word, s0.on], [null, 'Two', [0, 1, 0]], 'it opens on the saved stop: ' + JSON.stringify(s0));
  await q.waitForTimeout(1150); const s1 = await read();
  assert.deepEqual([s1.tps, s1.word, s1.on], ['2', 'Three', [0, 0, 1]], 'then the next stop, by our stylesheet\'s rules: ' + JSON.stringify(s1));
  assert.ok(/\bu1\b/.test(s1.cls) && /\bis-three\b/.test(s1.cls) && !/\bis-two\b/.test(s1.cls), 'the part keeps our stylesheet\'s name: ' + s1.cls);
  await q.waitForTimeout(1800); const s3 = await read();
  assert.deepEqual([s3.tps, s3.word], [null, 'Two'], 'and round to the saved stop again: ' + JSON.stringify(s3));
  // While our tools read the copy it stays put.
  const r = await b.newPage(); await r.addInitScript(() => { window.__pvStill = true; }); await r.goto(base + '/copy', { waitUntil: 'load' }); await r.waitForTimeout(1200);
  assert.equal(await r.evaluate(() => document.querySelector('.word').textContent), 'Two', 'still while read by our tools');
} finally { // A slideshow's dots that the site keeps beside its box (Robags, 2026-12-30) are no such parts.
  for (const off of ['', 'timedNotDots']) {
    process.env.PRESERVE_PLATFORM = 'shopify'; process.env.PRESERVE_OFF = off;
    const q = await b.newPage(); await q.setContent(live.replace('<p id="clock">', '<div class="swiper-pagination">' + [0, 1, 2].map((i) => `<span class="swiper-pagination-bullet${i ? '' : ' on'}" style="width:9px;height:9px;display:inline-block;background:#000"></span>`).join('') + '</div><p id="clock">').replace('</body>', "<script>var d=0,B=document.querySelectorAll('.swiper-pagination-bullet');setInterval(function(){B[d].classList.remove('on');d=(d+1)%3;B[d].classList.add('on')},1000)</script></body>"));
    await q.evaluate(timedPartsArm, tpSkip()); await q.waitForTimeout(3200); await timedParts(q, { quietMs: 3000, maxMs: 20000 });
    assert.equal(await q.evaluate(() => document.querySelectorAll('.swiper-pagination-bullet[data-pv-tp]').length), off ? 3 : 0, `the dots stay the slideshow's ${off}`);
    await q.close(); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF;
  }
  await b.close(); srv.close(); }
console.log('ok: parts changed on a timer go round in the copy');
process.exit(0);
