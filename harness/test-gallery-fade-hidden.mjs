// A fading slideshow whose step classes hide the slide going out ("visibility: hidden") keeps that slide drawn until
// the copy's fade is over. The player writes its own opacity fade over the site's, and the site's rule that held the
// hiding back by the fade's length (transition: opacity 0s .6s, visibility 0s .6s) went with it: the slide going out
// vanished at once while the next one was still fading in, and Betterment's hero showed bare background for most
// of each move, held for "gaps while it moves" every round (custom-built sites, round 11, 2026-12-26).
// window.__pvNoFadeVis switches it off.
// Usage: node test-gallery-fade-hidden.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

// As the capture saves such a slideshow: slides stacked in one place, the shown one in the flow and opaque, the others
// absolute, see-through and hidden; one step per slide, and four dots.
const N = 3, on = 'slide on', off = 'slide off';
const steps = [...Array(N)].map((_, i) => [...Array(N)].map((_, j) => [j === i ? on : off, '', '', j]));
const cfg = JSON.stringify({ id: 0, auto: 0, w: 600, steps, dt: [5000, 5000, 5000], pick: [0, 1, 2] }).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const saved = `<!doctype html><body style="margin:0;background:#fff"><style>.box{position:relative;width:600px;height:300px;display:grid}
.slide{grid-area:1/1;width:600px;height:300px}.on{position:relative;opacity:1;visibility:visible;transition:opacity .6s,visibility .6s}
.off{position:absolute;top:0;left:0;opacity:0;visibility:hidden;transition:opacity 0s .6s,visibility 0s .6s}
.s0{background:#c00}.s1{background:#00c}.s2{background:#0a0}.dot{width:20px;height:20px;background:#333;display:inline-block;margin:4px}</style>
<div class="box" data-pv-gal="${cfg}">${[...Array(N)].map((_, j) => `<div class="${j ? off : on} s${j}" data-pv-gi="${j}"></div>`).join('')}</div>
<div><button class="dot" data-pv-gal-next="0" aria-label="next"></button></div></body>`;

const b = await launch();
try {
  const run = async (flag) => {
    const c = await b.newPage({ viewport: { width: 800, height: 500 } });
    await c.setContent(saved.replace('</body>', (flag ? '<script>window.__pvNoFadeVis=true</script>' : '') + GALLERY_SCRIPT + '</body>')); await c.waitForTimeout(300);
    // Share of the box's middle row of pixels that is mostly bare (light: white with a little colour over it).
    const bare = async () => { const png = await c.screenshot({ clip: { x: 0, y: 150, width: 600, height: 1 } });
      const { PNG } = await import('pngjs'); const im = PNG.sync.read(png); let w = 0; for (let x = 0; x < im.width; x++) { const k = (x * 4); if ((im.data[k] + im.data[k + 1] + im.data[k + 2]) / 3 > 170) w++; } return w / im.width; };
    const rest = await bare();
    await c.click('[data-pv-gal-next]'); const mids = [];
    for (const ms of [120, 200, 300]) { await c.waitForTimeout(ms - (mids.length ? [120, 200, 300][mids.length - 1] : 0)); mids.push(await bare()); }
    mids.out = await c.evaluate(() => getComputedStyle(document.querySelector('.s0')).visibility);
    await c.waitForTimeout(1200); const end = await bare();
    const outMid = mids.out;
    const shown = await c.evaluate(() => [...document.querySelectorAll('.slide')].map((e) => getComputedStyle(e).visibility[0] + (+getComputedStyle(e).opacity).toFixed(1)).join(' '));
    await c.close(); return { rest, mids, end, shown, outMid };
  };
  const onRun = await run(false), offRun = await run(true);
  if (process.env.DBG) console.log(JSON.stringify({ onRun, offRun }));
  assert.equal(onRun.rest, 0, 'at rest the first slide fills the box');
  assert.ok(Math.max(...onRun.mids) < 0.3, 'mid-fade the box is mostly drawn: ' + onRun.mids);
  assert.equal(onRun.end, 0, 'after the fade the next slide fills the box');
  assert.equal(onRun.shown, 'h0.0 v1.0 h0.0', 'and the one gone out is hidden at the end: ' + onRun.shown);
  assert.equal(onRun.outMid, 'visible', 'the slide going out is still drawn mid-fade');
  assert.equal(offRun.outMid, 'hidden', 'with the rule off it is gone at once');
  console.log('ok test-gallery-fade-hidden');
} finally { await b.close(); }
