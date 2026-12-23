// An entrance a site's script starts a few frames after the scroll that brings the part to its point (Webflow's
// interactions, GSAP's ScrollTrigger: they look at the scroll on their own tick and draw on the next). Once a part had
// used up its three waits, a step of the recorder lasted two frames, the start was noticed a step or two on, and the
// copy began the entrance further up the window: myRipple's three columns (2026-12-23) are in by a tenth of the window
// on the live page and came in at 14% in the copy, so stopped in between a visitor saw an empty row and the copy was
// held (missing-on-scroll). The recorder gives a step three more frames while a part may be about to start.
// Usage: node test-reveal-answer-lag.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';

const live = `<!doctype html><style>body{margin:0}.gap{height:1500px}.row{display:flex;gap:20px;height:160px}.col{flex:1;background:#36c;opacity:0}</style>
<div class="gap"></div><div class="row"><div class="col" id="a">One</div><div class="col" id="b">Two</div><div class="col" id="c">Three</div></div><div class="gap"></div>
<script>var cols=[].slice.call(document.querySelectorAll('.col')),due=0,gone=0;
// The place is judged when the scroll happens; the first frame is drawn four frames on.
addEventListener('scroll',function(){if(!gone&&!due&&cols[0].getBoundingClientRect().top<=innerHeight*0.9)due=4});
(function tick(){requestAnimationFrame(tick);if(gone||!due||--due)return;gone=1;
  cols.forEach(function(e,i){var t0=performance.now()+i*50;(function s(){var p=Math.max(0,Math.min(1,(performance.now()-t0)/600));e.style.opacity=p;if(p<1)requestAnimationFrame(s)})()})})();</script>`;
const run = async (off) => {
  process.env.PRESERVE_OFF = off; const { scrollReveals } = await import('./capture.mjs?' + off);
  const browser = await launch(); const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(live); await sleep(300);
  await scrollReveals(page);
  const f = await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => JSON.parse(e.getAttribute('data-pv-reveal')).f));
  await browser.close(); return f;
};
const on = await run('');
assert.equal(on.length, 3, 'the three columns are kept as entrances: ' + JSON.stringify(on));
assert.ok(on.every((f) => f > 0.08 && f < 0.127), 'each starts where the live page starts it, a tenth of the way up the window: ' + JSON.stringify(on));
const off = await run('revealLag');
assert.ok(off.length === 3 && off.every((f) => f > 0.127), 'with the rule off the start is noticed late, as before: ' + JSON.stringify(off));
console.log('reveal answer lag: ok');
process.exit(0);
