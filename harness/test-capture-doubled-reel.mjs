// A strip that holds each picture twice and starts over from the first copy when the second comes up (four pictures as
// eight slides: after four presses the first slide is current again). The capture must still record it as a strip, so
// the copy lays the slides out side by side and slides them, instead of replaying saved positions, where pictures flew
// off and left the strip blank mid-slide (2026-12-13). Made-up page.
// Usage: node test-capture-doubled-reel.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { recordGalleries } from './capture.mjs';
import { GALLERY_SCRIPT } from './build.mjs';

const pic = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="${c}"/></svg>`);
const cols = ['#a33', '#3a3', '#33a', '#aa3'];
const html = `<!doctype html><body style="margin:0"><div class="gallery-reel" style="position:relative;width:1000px;height:300px;overflow:hidden">
<div class="line" style="position:relative;width:1000px;height:300px">
${[0, 1, 2, 3, 4, 5, 6, 7].map((j) => `<figure class="pic" style="position:absolute;left:0;top:0;margin:0;width:200px;height:300px;transform:matrix(1, 0, 0, 1, -9999, 0)"><img src="${pic(cols[j % 4])}" style="display:block;width:100%;height:100%"></figure>`).join('')}
</div><button data-next aria-label="Next" style="position:absolute;right:10px;top:130px;width:40px;height:40px;z-index:2">&gt;</button></div>
<script>
var figs = [].slice.call(document.querySelectorAll('.pic')), N = figs.length, cur = 0, busy = 0;
// The current slide rests in the middle; two show on either side; the rest are parked far off.
function place(p) { figs.forEach(function (f, j) { var d = ((j - p) % N + N) % N; if (d > N / 2) d -= N; var x = Math.abs(d) <= 2.5 ? 400 + d * 200 : -9999; f.style.transform = 'matrix(1, 0, 0, 1, ' + x + ', 0)'; }); }
place(0);
document.querySelector('[data-next]').addEventListener('click', function () {
  if (busy) return; busy = 1; var t0 = performance.now(), from = cur;
  (function step(t) { var k = Math.min(1, (t - t0) / 300); place(from + k);
    if (k < 1) return requestAnimationFrame(step);
    cur = (from + 1) % (N / 2); place(cur); busy = 0; })(t0);
});
</script></body>`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
await page.setContent(html); await page.waitForTimeout(500);
const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 12, maxMs: 30000 });
const g = out.find((r) => r.kind === "gallery-reel");
assert.ok(g, 'the carousel was recorded: ' + JSON.stringify(out));
assert.ok(g.strip, 'recorded as a strip of slides: ' + JSON.stringify(g));
assert.equal(g.strip.slides, 8, 'all eight slides are in the strip');
assert.equal(g.strip.endless, true, 'it goes round for ever');
assert.equal(g.strip.align, 'c', 'the current slide rests in the middle');
const cfg = await page.evaluate(() => JSON.parse(document.querySelector('[data-pv-gal]').getAttribute('data-pv-gal')));
assert.deepEqual(cfg.strip.cur, [0, 1, 2, 3], 'the steps are read up to where they come round');
assert.equal(cfg.strip.loop, 4, 'and the copy is told to start over after four slides');
// The copy's player on the same page (the page's own arrow code taken off): four presses bring the first slide back to
// the middle, not its second copy, and every slide in view is one the capture saw in view.
await page.evaluate((code) => {
  const b = document.querySelector('[data-next]'), c = b.cloneNode(true); b.replaceWith(c);
  const s = document.createElement('script'); s.textContent = code; document.body.appendChild(s);
}, GALLERY_SCRIPT.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
await page.waitForTimeout(300);
const mid = () => page.evaluate(() => [...document.querySelectorAll('.pic')].findIndex((e) => Math.abs(e.getBoundingClientRect().left - 400) < 3));
assert.equal(await mid(), 0, 'the player starts on the first slide');
for (let k = 1; k <= 3; k++) { await page.click('[data-pv-gal-next]'); await page.waitForTimeout(1200); assert.equal(await mid(), k % 4, 'press ' + k + ' rests on slide ' + (k % 4)); }
// The press that comes round starts over before it moves: the slide gliding to the middle is the first copy itself, so
// nothing is swapped once the strip has come to rest (the swap showed as a blink where pictures fade in).
await page.click('[data-pv-gal-next]'); await page.waitForTimeout(120);
const coming = await page.evaluate(() => [...document.querySelectorAll('.pic')].findIndex((e) => { const x = e.getBoundingClientRect().left; return x >= 397 && x < 600; }));
assert.equal(coming, 0, 'mid-move the slide coming to the middle is the first copy, not its twin: ' + coming);
await page.waitForTimeout(900); assert.equal(await mid(), 0, 'press 4 rests on slide 0');

// A row of thirty that plays by itself, watched for five turns only: it does not end where the watch did.
// PRESERVE_OFF=timerGoesOn
const long = `<!doctype html><body style="margin:0"><div class="gallery-reel" style="position:relative;width:1000px;height:300px;overflow:hidden"><div class="line" style="position:relative;width:1000px;height:300px">
${Array.from({ length: 30 }, (_, j) => `<figure class="pic" style="position:absolute;left:0;top:0;margin:0;width:200px;height:300px"><img src="${pic(cols[j % 4])}" style="display:block;width:100%;height:100%"></figure>`).join('')}
</div></div><script>
var figs = [].slice.call(document.querySelectorAll('.pic')), N = 30, cur = 0;
function place(p) { figs.forEach(function (f, j) { var d = ((j - p) % N + N) % N, x = d <= 6 ? d * 200 : -9999; f.style.transform = 'matrix(1, 0, 0, 1, ' + x + ', 0)'; }); }
place(0); setInterval(function () { var t0 = performance.now(), from = cur; cur = (cur + 1) % N;
  (function step(t) { var k = Math.max(0, Math.min(1, (t - t0) / 250)); place(from + k); if (k < 1) requestAnimationFrame(step); else place(cur); })(t0); }, 1500);
</script></body>`;
const row = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const p = await browser.newPage({ viewport: { width: 1200, height: 700 } }); await p.setContent(long);
  const o = await recordGalleries(p, { watchMs: 4000, maxSteps: 6, maxMs: 30000 }), r = o.find((x) => x.kind === 'gallery-reel');
  delete process.env.PRESERVE_OFF; await p.close(); return r;
};
const on = await row(); assert.ok(on?.strip && on.how === 'timer' && on.steps < 30, 'a self-playing strip, part of it watched: ' + JSON.stringify(on));
assert.equal(on.strip.endless, true, 'it goes on');
assert.equal((await row('timerGoesOn')).strip.endless, false, 'with the rule off it ends where the watch did');

// A row turned every seven seconds by a timer, met right after a turn with a watch of only two: the page's own timer
// says how long to wait. PACE_INIT; PRESERVE_OFF=timerPace leaves it out of the capture.
const { PACE_INIT } = await import('./capture.mjs');
const slow = async (noted) => {
  const c = await browser.newContext({ viewport: { width: 1200, height: 700 } }); if (noted) await c.addInitScript(PACE_INIT);
  const p = await c.newPage(); await p.route('https://slow.test/**', (r) => r.fulfill({ contentType: 'text/html', body: long.replace('}, 1500);', '; window.__turns = (window.__turns || 0) + 1; }, 7000);') }));
  await p.goto('https://slow.test/'); await p.waitForFunction(() => window.__turns, null, { timeout: 12000 }); await p.waitForTimeout(400);
  const r = (await recordGalleries(p, { watchMs: 2000, maxSteps: 2, maxMs: 20000 })).find((x) => x.kind === 'gallery-reel'); await c.close(); return r;
};
const seen = await slow(true); assert.equal(seen?.how, 'timer', 'the row is seen to turn: ' + JSON.stringify(seen)); assert.equal(seen.auto, 7000, 'at the pace of its timer');
assert.notEqual((await slow(false))?.how, 'timer', 'without the note the watch ends before it turns');
await browser.close();
console.log('capture doubled reel: ok');
process.exit(0);
