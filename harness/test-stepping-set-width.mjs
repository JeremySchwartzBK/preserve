// A set of parts that step between places a whole number of their own widths apart (slides side by side, each as wide
// as the window): the site's code moved them by distances worked out from the width at that moment, and the recorder
// saved those as plain distances. At any other width the stand-in then stepped too far or not far enough, so the next
// picture overlapped the one showing or a gap opened (a first-copy fix on a hotel group's opening slideshow,
// 2026-12-23). The places now go with the size the parts had, and the stand-in steps by the size they have now, and
// puts them right at once, without a slide, when the window changes size. A fan of cards a fixed distance apart
// (test-stepping-set.mjs) is not such a set and keeps its distances.
// Usage: node test-stepping-set-width.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { steppingSets } from './capture.mjs';
import { CYCLE_SCRIPT } from './build.mjs';
const b = await launch();
const PAGE = `<!doctype html><body style="margin:0"><div id="show" style="position:relative;height:300px;overflow:hidden">
${[0, 1, 2, 3].map((i) => `<div class="s" style="position:absolute;left:0;top:0;width:100%;height:300px;background:hsl(${i * 80},60%,50%)">${i}</div>`).join('')}</div>
<script>var S=[].slice.call(document.querySelectorAll('.s')),k=0;
function put(){var w=S[0].offsetWidth;S.forEach(function(s,i){var at=((i-k)%4+4)%4;s.style.transition=at===3?'none':'transform .4s';s.style.transform='translate3d('+((at===3?-1:at)*w)+'px,0,0)'})}
put();setInterval(function(){k++;put()},1300)</script></body>`;
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
await p.setContent(PAGE);
assert.equal(await steppingSets(p, { perScreenMs: 2800 }), 1, 'the slideshow is found');
const cy = await p.evaluate(() => JSON.parse(document.getElementById('show').getAttribute('data-pv-cycle')));
assert.deepEqual(cy.u, [900, 0], 'its places are whole slide widths apart, and the width goes along: ' + JSON.stringify(cy));
const html = await p.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
// The copy at another width: every slide a whole number of that width from the one showing, before and after a step.
const where = (q) => q.evaluate(() => [...document.querySelectorAll('.s')].map((c) => Math.round(new DOMMatrix(getComputedStyle(c).transform).m41)).sort((x, y) => x - y));
const q = await b.newPage({ viewport: { width: 600, height: 600 } });
await q.setContent(html + CYCLE_SCRIPT); await q.waitForTimeout(150);
assert.deepEqual(await where(q), [-600, 0, 600, 1200], 'at 600 wide the slides sit 600 apart');
await q.waitForTimeout(cy.T + 700);
assert.deepEqual(await where(q), [-600, 0, 600, 1200], 'and still do after a step');
// The window changes size: the slides are in their new places at once, not sliding there.
await q.setViewportSize({ width: 1100, height: 600 }); await q.waitForTimeout(120);
assert.deepEqual(await where(q), [-1100, 0, 1100, 2200], 'after a resize they sit 1100 apart straight away');
// Without the size (a copy saved before this, or the rule off) the distances stay as saved.
const old = await b.newPage({ viewport: { width: 600, height: 600 } });
await old.setContent(html.replace(/,&quot;u&quot;:\[900,0\]/, '') + CYCLE_SCRIPT); await old.waitForTimeout(150);
assert.deepEqual(await where(old), [-900, 0, 900, 1800], 'as before without it');
await b.close();
console.log('stepping set width: ok');
process.exit(0);
