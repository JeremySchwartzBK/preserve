// A set of tabs that moves on by itself only while it is in the window (Uptut, Webflow: a tool steps through five tabs
// every six seconds once the set is in view). At the top of the page, where the watch for timed changes is kept,
// nothing changes, so no round was found and the copy stood on whichever tab the capture caught: tab 3 on the phone,
// with the live page on tab 1 (redo round, 2026-12-25). Where the page at rest shows no change, each set of tabs is
// brought into the window and watched the same way. A set of tabs that does not move costs one quiet wait and marks
// nothing, and the page is left where it was. Usage: node test-timed-parts-tabs-in-view.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { timedPartsArm, timedParts, TP_SKIP } from './timed-parts.mjs';
const b = await launch();
const html = (auto) => `<!doctype html><body style="margin:0"><div style="height:2400px">top</div>
<div id="tabs"><div role="tablist" style="display:flex;width:400px;height:40px">${[0, 1, 2].map((i) => `<a role="tab" class="tab${i ? '' : ' cur'}" style="flex:1">Tab ${i + 1}</a>`).join('')}</div>
<div>${[0, 1, 2].map((i) => `<div class="pane${i ? '' : ' on'}" style="height:100px">Pane ${i + 1}</div>`).join('')}</div></div>
<style>.pane{display:none}.pane.on{display:block}.cur{font-weight:bold}</style><div style="height:2400px">end</div>
<script>var k=0,t=null,T=[].slice.call(document.querySelectorAll('.tab')),P=[].slice.call(document.querySelectorAll('.pane'));
function step(){k=(k+1)%3;T.forEach(function(e,i){e.classList.toggle('cur',i===k)});P.forEach(function(e,i){e.classList.toggle('on',i===k)})}
if(${auto})new IntersectionObserver(function(en){if(en[0].isIntersecting){if(!t)t=setInterval(step,1000)}else{clearInterval(t);t=null}}).observe(document.getElementById('tabs'));</script></body>`;
const run = async (auto, opts) => {
  const p = await b.newPage({ viewport: { width: 600, height: 500 } });
  await p.setContent(html(auto)); await p.evaluate(timedPartsArm, TP_SKIP);
  const t0 = Date.now(), r = await timedParts(p, { quietMs: 2500, ...opts });
  const out = await p.evaluate(() => ({ y: scrollY, root: document.documentElement.getAttribute('data-pv-tparts'), marked: document.querySelectorAll('[data-pv-tp]').length }));
  await p.close(); return { r, ms: Date.now() - t0, ...out };
};
const a = await run(true);
assert.ok(a.r.found === 1 && a.r.stops === 3 && a.r.place === 'tabs' && a.r.dt.every((d) => Math.abs(d - 1000) <= 150), 'the round is found where the tabs are: ' + JSON.stringify(a.r));
assert.equal(a.marked, 6, 'three tabs and three panes are marked');
assert.equal(a.y, 0, 'the page is left where it was');
// Tabs that stay put: nothing marked, one quiet wait more, the page left where it was.
const s = await run(false);
assert.ok(s.r.found === 0 && s.marked === 0 && s.y === 0 && !s.root, 'tabs that do not move mark nothing: ' + JSON.stringify(s));
assert.ok(s.ms < 12000, 'and cost a quiet wait, not the whole watch: ' + s.ms);
// The rule off: as before, nothing found.
const off = await run(true, { tabPlaces: false });
assert.ok(off.r.found === 0 && off.marked === 0, 'off: ' + JSON.stringify(off.r));
await b.close();
console.log('timed parts, tabs in view: ok');
