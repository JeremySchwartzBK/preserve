// A set of parts that step between places on a timer and pause there (ramp.com's hero, 2026-12-12: a fan of cards,
// each sliding into its neighbour's place every few seconds). The site's code is dropped, so the copy's fan stood
// still. The recorder now finds the places and the order they are handed round in, and our stand-in steps the same
// way, from wherever the page was saved. Usage: node test-stepping-set.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { steppingSets } from './capture.mjs';
import { CYCLE_SCRIPT } from './build.mjs';
import { TPARTS_SCRIPT } from './timed-parts.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
await p.setContent(`<!doctype html><body style="margin:0"><div id="fan" style="position:relative;height:300px;margin-top:100px">
${[0, 1, 2, 3, 4].map((i) => `<div class="c" style="position:absolute;left:0;top:0;width:200px;height:200px;background:hsl(${i * 70},60%,50%)">${i}</div>`).join('')}</div>
<script>var C=[].slice.call(document.querySelectorAll('.c')),P=[[0,.6,1],[170,.8,2],[350,1,3],[530,.8,2],[700,.6,1]],k=0;
function put(){C.forEach(function(c,i){var q=P[(i+k)%5];c.style.transition='transform .4s';c.style.transform='translate3d('+q[0]+'px,0,0) scale('+q[1]+')';c.style.zIndex=q[2]})}
put();setInterval(function(){k++;put()},1300)</script></body>`);
const n = await steppingSets(p, { perScreenMs: 2800 });
assert.equal(n, 1, 'the fan is found');
const cy = await p.evaluate(() => JSON.parse(document.getElementById('fan').getAttribute('data-pv-cycle')));
assert.ok(Math.abs(cy.T - 1300) < 150 && cy.places.length === 5 && cy.keys.includes('t') && cy.keys.includes('z'), 'with its timing and places: ' + JSON.stringify(cy));
// The copy: saved mid-step, the site's code gone, our stand-in steps it.
await p.waitForTimeout(1300 + 150);
const html = await p.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
await p.setContent(html + CYCLE_SCRIPT);
const where = () => p.evaluate(() => [...document.querySelectorAll('.c')].map((c) => Math.round(new DOMMatrix(getComputedStyle(c).transform).m41)));
await p.waitForTimeout(100); const a = await where();
assert.deepEqual([...a].sort((x, y) => x - y), [0, 170, 350, 530, 700], 'opens with every card in a place: ' + a);
await p.waitForTimeout(cy.T + 600); const b2 = await where();
assert.deepEqual([...b2].sort((x, y) => x - y), [0, 170, 350, 530, 700], 'still in places after a step: ' + b2);
assert.notDeepEqual(a, b2, 'and the cards have moved on');
// Each card moved to the place the site would have sent it to.
const P = [0, 170, 350, 530, 700], next = (x) => { const i = P.indexOf(x); return P[cy.m[i]]; };
assert.deepEqual(b2, a.map(next), 'the way the site hands them round');
// The same moving parts as the slides of a carousel our slider script already plays (a Swiper, known by what it
// leaves on its element) are left to that script: marked here too, two scripts moved the same slides and a slideshow
// that opens the page was pushed out of view, leaving the first screen bare (2026-12-14).
const q = await b.newPage({ viewport: { width: 900, height: 600 } });
await q.setContent(`<!doctype html><body style="margin:0"><div id="row" style="position:relative;height:300px;margin-top:100px"><div id="fan" class="track" style="position:relative;height:300px">
${[0, 1, 2, 3, 4].map((i) => `<div class="c" style="position:absolute;left:0;top:0;width:200px;height:200px;background:hsl(${i * 70},60%,50%)">${i}</div>`).join('')}</div></div>
<script>document.getElementById('row').swiper={params:{effect:'slide'}};var C=[].slice.call(document.querySelectorAll('.c')),P=[[0,.6,1],[170,.8,2],[350,1,3],[530,.8,2],[700,.6,1]],k=0;
function put(){C.forEach(function(c,i){var q=P[(i+k)%5];c.style.transition='transform .4s';c.style.transform='translate3d('+q[0]+'px,0,0) scale('+q[1]+')';c.style.zIndex=q[2]})}
put();setInterval(function(){k++;put()},1300)</script></body>`);
assert.equal(await steppingSets(q, { perScreenMs: 2800 }), 0, 'slides of a carousel the slider script plays are not marked as a stepping set');
assert.equal(await q.evaluate(() => document.querySelectorAll('[data-pv-cycle],[data-pv-cyc]').length), 0, 'and carry no marks');
// A row that goes round out of sight: the photo leaving at the left, out of the frame, comes back in at the right,
// also out of the frame, by a jump, not a slide back across the whole row (AvroKO's hero, 2026-12-23).
const r = await b.newPage({ viewport: { width: 900, height: 600 } });
const places = [-200, 0, 200, 400, 600].map((x) => ({ t: `matrix(1, 0, 0, 1, ${x}, 0)` }));
await r.setContent(`<!doctype html><body style="margin:0"><div style="width:200px;height:150px;overflow:hidden;margin:50px"><div id="row" style="position:relative;height:150px" data-pv-cycle='${JSON.stringify({ places, m: [4, 0, 1, 2, 3], T: 500, d: 300, keys: ['t'] })}'>
${[0, 1, 2, 3, 4].map((i) => `<div data-pv-cyc="${i}" style="position:absolute;left:0;top:0;width:200px;height:150px;background:hsl(${i * 70},60%,50%);transform:matrix(1, 0, 0, 1, ${places[i].t.match(/(-?\d+), 0\)$/)[1]}, 0)">${i}</div>`).join('')}</div></div>` + CYCLE_SCRIPT);
await r.waitForTimeout(650);
const tr = await r.evaluate(() => [...document.querySelectorAll('[data-pv-cyc]')].map((e) => [Math.round(new DOMMatrix(e.style.transform).m41), e.style.transition.startsWith('none')]));
const wrapped = tr.find(([x]) => x === 600), others = tr.filter(([x]) => x !== 600);
assert.ok(wrapped && wrapped[1], 'the photo that goes round out of sight jumps: ' + JSON.stringify(tr));
assert.ok(others.every(([, j]) => !j), 'the others slide: ' + JSON.stringify(tr));
// Its own arrows (AvroKO's hero: data-slider-button-next and -prev, inside the slider's link) step the set in the
// copy, without following the link, and the slide counter, a timed round of its own, follows the press.
process.env.PRESERVE_PLATFORM = 'any';
const s = await b.newPage({ viewport: { width: 900, height: 600 } });
await s.setContent(`<!doctype html><body style="margin:0"><a href="/work" id="lnk" style="display:block;margin:40px"><div id="sl">
<div style="width:200px;height:150px;overflow:hidden"><div id="row" style="position:relative;height:150px">
${[0, 1, 2, 3, 4].map((i) => `<div class="ph" style="position:absolute;left:0;top:0;width:200px;height:150px;background:hsl(${i * 70},60%,50%)">${i}</div>`).join('')}</div></div>
<div data-slider-button-prev="x" style="width:30px;height:30px;background:#000"></div><div data-slider-button-next="x" style="width:30px;height:30px;background:#000"></div></div></a>
<script>var C=[].slice.call(document.querySelectorAll('.ph')),k=0;function put(){C.forEach(function(c,i){var x=(((i-k)%5+5)%5)*200-200;c.style.transition='transform .3s';c.style.transform='translate3d('+x+'px,0,0)'})}
put();setInterval(function(){k++;put()},1200)</script></body>`);
assert.equal(await steppingSets(s, { perScreenMs: 4200 }), 1, 'the row is found');
const marks = await s.evaluate(() => [...document.querySelectorAll('[data-pv-cycn]')].map((e) => e.getAttribute('data-pv-cycn')).sort());
assert.deepEqual(marks, ['0:-1', '0:1'], 'its arrows are marked: ' + marks);
const saved = await s.evaluate(() => { document.querySelectorAll('script').forEach((x) => x.remove()); document.documentElement.setAttribute('data-pv-tparts', JSON.stringify({ n: 5, dt: [600000], cur: 0 })); const n = document.createElement('span'); n.id = 'count'; n.textContent = '01'; n.setAttribute('data-pv-tp', JSON.stringify({ s: [[], [], [], [], []], t: ['01', '02', '03', '04', '05'] })); document.getElementById('sl').appendChild(n); return document.documentElement.outerHTML; });
let went = 0; s.on('framenavigated', () => { went++; });
await s.setContent(saved + CYCLE_SCRIPT + TPARTS_SCRIPT); went = 0;
const lead = () => s.evaluate(() => [...document.querySelectorAll('[data-pv-cyc]')].map((e) => Math.round(new DOMMatrix(e.style.transform).m41)));
await s.waitForTimeout(100); const l0 = await lead();
await s.click('[data-slider-button-next]'); await s.waitForTimeout(400); const l1 = await lead();
assert.notDeepEqual(l0, l1, 'next steps the row');
assert.equal(await s.textContent('#count'), '02', 'and the counter follows');
await s.click('[data-slider-button-prev]'); await s.waitForTimeout(400);
assert.deepEqual(await lead(), l0, 'previous steps it back');
assert.equal(await s.textContent('#count'), '01', 'and the counter with it');
assert.equal(went, 0, 'the slider\'s link is not followed');
await s.waitForTimeout(700); assert.equal(await s.getAttribute('#lnk', 'href'), '/work', 'the link is put back after the press');
// A drag over it steps it too, either way, without following the link (PRESERVE_OFF=cycleDrag).
const box = await s.evaluate(() => { const r = document.querySelector('#row').parentElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
const drag = async (dx) => { await s.mouse.move(box.x, box.y); await s.mouse.down(); for (let k = 1; k <= 6; k++) await s.mouse.move(box.x + dx * k / 6, box.y + 2); await s.mouse.up(); await s.waitForTimeout(400); };
const d0 = await lead(); await drag(-90); const d1 = await lead();
assert.notDeepEqual(d0, d1, 'dragging left steps it on'); assert.equal(await s.textContent('#count'), '02', 'and the counter follows');
await drag(90); const d2 = await lead(); assert.deepEqual(d2, d0, 'dragging right steps it back: ' + JSON.stringify([d0, d1, d2]));
assert.equal(went, 0, 'a drag does not follow the link');
await b.close();
console.log('stepping set: ok');
