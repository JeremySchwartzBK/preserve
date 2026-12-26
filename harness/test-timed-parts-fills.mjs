// A line that fills while a stop of a timed round lasts (Uptut, Webflow: five tabs that step every six seconds, each
// with a thin line the site's code widens frame by frame from empty to full while its tab is the current one). The
// copy stepped through the tabs with every line standing as it was saved, and the check held it as standing still
// where the live page moves (redo round, 2026-12-25). The watch for timed changes notes each size the code writes
// on a part; a part inside the round that grows through one stop and stands at the others is marked (data-pv-tpf)
// with its stop and where it runs from and to, and the copy's player runs it for that stop's time.
// Usage: node test-timed-parts-fills.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { timedPartsArm, timedParts, TP_SKIP, TPARTS_SCRIPT } from './timed-parts.mjs';
const b = await launch();
const html = `<!doctype html><body style="margin:0"><div id="tabs"><div style="display:flex;width:600px;height:40px">${[0, 1, 2].map((i) => `<a class="tab${i ? '' : ' cur'}" style="flex:1;position:relative">Tab ${i + 1}<div class="bar" style="position:absolute;left:0;bottom:0;width:100%;height:4px"><div class="fill" style="width:0%;height:4px;background:#a00"></div></div></a>`).join('')}</div>
<div>${[0, 1, 2].map((i) => `<div class="pane${i ? '' : ' on'}" style="height:100px">Pane ${i + 1}</div>`).join('')}</div>${[0, 1, 2].map((i) => `<div class="det" style="height:${i ? '0px' : 'auto'};overflow:hidden">Detail ${i + 1}<br>more</div>`).join('')}<div id="clock" style="width:10%;height:4px;background:#00a"></div></div>
<style>.pane{display:none}.pane.on{display:block}.cur{font-weight:bold}</style>
<script>var k=0,t0=performance.now(),D=1500,T=[].slice.call(document.querySelectorAll('.tab')),P=[].slice.call(document.querySelectorAll('.pane')),F=[].slice.call(document.querySelectorAll('.fill')),E=[].slice.call(document.querySelectorAll('.det')),stop=false;
function frame(){if(stop)return;var x=(performance.now()-t0)/D;if(x>=1){F[k].style.width='0%';k=(k+1)%3;t0=performance.now();x=0;T.forEach(function(e,i){e.classList.toggle('cur',i===k)});P.forEach(function(e,i){e.classList.toggle('on',i===k)});E.forEach(function(e,i){var kk=k;e.style.height='17.5px';setTimeout(function(){if(!stop)e.style.height=i===kk?'auto':'0px'},300)})}
F[k].style.width=(x*100).toFixed(2)+'%';document.getElementById('clock').style.width=(10+Math.random()*50)+'%';requestAnimationFrame(frame)}requestAnimationFrame(frame);</script></body>`;
const run = async (opts) => {
  const p = await b.newPage({ viewport: { width: 700, height: 500 } });
  await p.setContent((opts && opts.html) || html); await p.evaluate(timedPartsArm, TP_SKIP); await p.waitForTimeout(3500);
  const r = await timedParts(p, { quietMs: 2500, ...opts });
  const marks = await p.evaluate(() => [...document.querySelectorAll('.fill')].map((e) => JSON.parse(e.getAttribute('data-pv-tpf') || 'null')));
  return { p, r, marks, other: await p.evaluate(() => document.querySelectorAll('[data-pv-tpf]:not(.fill)').length) };
};
const a = await run();
assert.ok(a.r.found === 1 && a.r.stops === 3 && a.r.fills === 3, 'the round and its three lines are found: ' + JSON.stringify(a.r));
assert.equal(a.other, 0, 'a part whose size jumps about is no line');
// Each line belongs to the stop its tab is current on, runs from empty to full, and stands empty at the other stops.
const tabs = await a.p.evaluate(() => [...document.querySelectorAll('.tab')].map((e) => JSON.parse(e.getAttribute('data-pv-tp')).s.findIndex((s) => s.includes('cur'))));
a.marks.forEach((m, i) => { assert.ok(m && m.pr === 'width' && m.k === tabs[i] && m.a <= 5 && m.b >= 90, 'line ' + i + ': ' + JSON.stringify(m)); m.r.forEach((x, j) => assert.ok(x !== null && x <= 5, 'line ' + i + ' stands empty at stop ' + j + ': ' + JSON.stringify(m))); });
// The copy's player: the site's code stopped, the line of the current tab grows and the others stand.
const play = async (p, pre) => {
  await p.evaluate((pre) => { window.stop = true; if (pre) window.__pvNoTpFill = true; }, pre); await p.waitForTimeout(100);
  await p.evaluate(() => { for (const e of document.querySelectorAll('.fill')) e.style.width = '37%'; });
  await p.addScriptTag({ content: TPARTS_SCRIPT.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '') });
  const read = () => p.evaluate(() => [[...document.querySelectorAll('.tab')].findIndex((e) => e.classList.contains('cur')), ...[...document.querySelectorAll('.fill')].map((e) => Math.round(e.getBoundingClientRect().width))]);
  const out = []; for (let i = 0; i < 8; i++) { await p.waitForTimeout(400); out.push(await read()); } return out;
};
const seen = await play(a.p);
// (Readings of one tab's stretch: its line only grows, the others stand at the empty size.)
const cur = [...new Set(seen.map((x) => x[0]))]; assert.ok(cur.length >= 2, 'the round goes on: ' + JSON.stringify(seen));
for (const c of cur) { const S = seen.filter((x) => x[0] === c); assert.ok(S.every((x, i) => !i || x[1 + c] > S[i - 1][1 + c]), 'the current line grows: ' + JSON.stringify(S)); assert.ok(S.every((x) => x.slice(1).every((w, j) => j === c || w <= 10)), 'the others stand empty: ' + JSON.stringify(S)); }
assert.ok(seen.some((x) => x[1 + x[0]] > 100), 'and gets well across (200 wide): ' + JSON.stringify(seen));
await a.p.close();
// The player's switch: the lines are left as saved.
const n = await run(); const kept = await play(n.p, true); await n.p.close();
assert.ok(kept.every((x) => x.slice(1).every((w) => w === 74)), 'switched off in the copy, lines stay as saved: ' + JSON.stringify(kept));
// The rule off: the round as before, no line marked.
const off = await run({ fills: false }); await off.p.close();
assert.ok(off.r.found === 1 && !off.r.fills && off.marks.every((m) => !m), 'off: ' + JSON.stringify(off.r));
// (2026-12-26, mwcivil.com) A panel the code opens with a height written on it (auto on the current tab, 0px on the
// others) is kept per stop (data-pv-tpr) and the copy's player opens and closes it with the round.
{
  const c = await run();
  const dets = await c.p.evaluate(() => [...document.querySelectorAll('.det')].map((e) => JSON.parse(e.getAttribute('data-pv-tpr') || 'null')));
  assert.ok(c.r.rests === 3, 'three panels kept: ' + JSON.stringify(c.r));
  dets.forEach((m, i) => assert.deepEqual(m && m.h, [0, 1, 2].map((k) => (k === tabs[i] ? 'auto' : '0px')), 'panel ' + i + ': ' + JSON.stringify(m)));
  await c.p.evaluate(() => { window.stop = true; }); await c.p.waitForTimeout(400);
  await c.p.evaluate(() => { for (const e of document.querySelectorAll('.det')) e.style.height = '0px'; });
  await c.p.addScriptTag({ content: TPARTS_SCRIPT.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '') });
  const seenD = []; for (let i = 0; i < 8; i++) { await c.p.waitForTimeout(400); seenD.push(await c.p.evaluate(() => [[...document.querySelectorAll('.tab')].findIndex((e) => e.classList.contains('cur')), ...[...document.querySelectorAll('.det')].map((e) => e.style.height)])); }
  assert.ok(new Set(seenD.map((x) => x[0])).size >= 2 && seenD.every((x) => x.slice(1).every((h, j) => h === (j === x[0] ? 'auto' : '0px'))), 'the open panel follows the round: ' + JSON.stringify(seenD));
  await c.p.close();
  const o = await run({ rests: false }); const none = await o.p.evaluate(() => document.querySelectorAll('[data-pv-tpr]').length); await o.p.close();
  assert.ok(!o.r.rests && none === 0, 'off: ' + JSON.stringify(o.r));
}
// (2026-12-26, mwcivil.com) The same line drawn at full width and scaled along its length, running back to empty over
// the start of the next stop: found, marked 'sx', and run by the player.
{
  const html2 = html.replace("F[k].style.width='0%';", "(function(e){var n=0,iv=setInterval(function(){n++;e.style.transform='translate3d(0px, 0px, 0px) scale('+Math.max(0,1-n/5).toFixed(3)+', 1)';if(n>=5)clearInterval(iv)},40)})(F[k]);")
    .replace("F[k].style.width=(x*100).toFixed(2)+'%';", "F[k].style.transform='translate3d(0px, 0px, 0px) scale('+x.toFixed(4)+', 1)';")
    .replace('requestAnimationFrame(frame);</script>', "F.forEach(function(e){e.style.width='100%';e.style.transformOrigin='0% 50%';e.style.transform='scale(0, 1)'});requestAnimationFrame(frame);</script>");
  assert.notEqual(html2, html);
  const d = await run({ html: html2 });
  assert.ok(d.r.fills === 3 && d.marks.every((m, i) => m && m.pr === 'sx' && m.k === tabs[i] && m.a <= 5 && m.b >= 90), 'three scaled lines: ' + JSON.stringify([d.r, d.marks]));
  await d.p.evaluate(() => { window.stop = true; }); await d.p.waitForTimeout(300);
  await d.p.addScriptTag({ content: TPARTS_SCRIPT.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '') });
  const S = []; for (let i = 0; i < 8; i++) { await d.p.waitForTimeout(400); S.push(await d.p.evaluate(() => [[...document.querySelectorAll('.tab')].findIndex((e) => e.classList.contains('cur')), ...[...document.querySelectorAll('.fill')].map((e) => Math.round(e.getBoundingClientRect().width))])); }
  for (const c of new Set(S.map((x) => x[0]))) { const Q = S.filter((x) => x[0] === c); assert.ok(Q.every((x, i) => !i || x[1 + c] > Q[i - 1][1 + c]) && Q.every((x) => x.slice(1).every((w, j) => j === c || w <= 10)), 'the scaled line of the current tab grows, the others stand empty: ' + JSON.stringify(Q)); }
  assert.ok(new Set(S.map((x) => x[0])).size >= 2 && S.some((x) => x[1 + x[0]] > 100), 'and the round goes on: ' + JSON.stringify(S));
  await d.p.close();
  const o = await run({ html: html2, fills: 1 }); await o.p.close();
  assert.ok(!o.r.fills, 'scaled lines off: ' + JSON.stringify(o.r));
}
await b.close();
console.log('timed parts, lines that fill: ok');
