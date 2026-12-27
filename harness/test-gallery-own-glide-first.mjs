// A slideshow whose slides the site moves with its own CSS glide, written on them only from the first move on, is
// left to that glide from the first press in the copy too. Webflow's slider keeps its slides without one until it
// first moves and writes "transform 500ms" on them from then on: the copy played the first press its own way, and
// "previous" on the first slide brought the last slide in the short way round where the live slider runs back
// through every slide (Volatus, held for "gaps while it moves" one day and ready the next; Webflow working set,
// 2026-12-25). What stands inside such a slide is carried by it. window.__pvNoOwnTo switches it off.
// Usage: node test-gallery-own-glide-first.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch } = await import('./lib.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

// The copy as the capture saves such a slider: every slide and what stands in it is a part, with its look at each step.
const N = 5, look = (i) => i ? `transition: all, transform 500ms; transform: translateX(${-300 * i}px); opacity: 1;` : 'transition: all; transform: translateX(0px); opacity: 1;';
const steps = [...Array(N)].map((_, i) => [...[...Array(N)].map(() => ['w-slide', look(i), '', 0]), ...[...Array(N)].map(() => ['card', '', '', 0])]);
const cfg = JSON.stringify({ id: 0, auto: 0, w: 420, steps, swipe: 1 }).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const saved = `<!doctype html><body style="margin:0"><style>.w-slider{position:relative;width:420px;height:200px}.w-slider-mask{overflow:hidden;white-space:nowrap;height:200px}
.w-slide{display:inline-block;width:300px;height:200px;vertical-align:top}.w-slider-arrow-left,.w-slider-arrow-right{position:absolute;top:80px;width:40px;height:40px;cursor:pointer;background:#000}.w-slider-arrow-right{right:0}</style>
<div class="w-slider" data-pv-gal="${cfg}"><div class="w-slider-mask">${[...Array(N)].map((_, j) => `<div class="w-slide" data-pv-gi="${j}" style="${look(0)}"><div class="card" data-pv-gi="${N + j}"><h3>Slide ${j + 1}</h3></div></div>`).join('')}</div>
<div class="w-slider-arrow-left" role="button" tabindex="0" aria-label="previous slide" data-pv-gal-prev="0"></div><div class="w-slider-arrow-right" role="button" tabindex="0" aria-label="next slide" data-pv-gal-next="0"></div></div></body>`;

const b = await launch();
try {
  const run = async (off) => {
    const c = await b.newPage({ viewport: { width: 800, height: 500 } });
    await c.setContent(saved.replace('</body>', (off ? '<script>window.__pvNoOwnTo=true</script>' : '') + GALLERY_SCRIPT + '</body>')); await c.waitForTimeout(300);
    const xs = () => c.evaluate(() => [...document.querySelectorAll('.w-slide')].map((e) => Math.round(e.getBoundingClientRect().left)));
    const card = () => c.evaluate(() => { const s = document.querySelector('.w-slide'), k = s.querySelector('.card'); return Math.round(k.getBoundingClientRect().left - s.getBoundingClientRect().left); });
    const rest = await xs();
    await c.click('.w-slider-arrow-left'); await c.waitForTimeout(220);
    const mid = await xs(), midCard = await card(); await c.waitForTimeout(1200); const end = await xs();
    await c.close(); return { rest, mid, midCard, end };
  };
  const on = await run(false), off = await run(true);
  if (process.env.DBG) console.log(JSON.stringify({ on, off }));
  assert.deepEqual(on.rest, [0, 300, 600, 900, 1200]);
  assert.deepEqual(on.end, [-1200, -900, -600, -300, 0], 'previous on the first slide ends on the last: ' + on.end);
  assert.ok(on.mid[0] < -100 && on.mid[0] > -1200, 'the row runs back through its slides, as the site moves it: ' + on.mid);
  assert.ok(on.mid.every((x, j) => j === 0 || x - on.mid[j - 1] === 300), 'all slides move as one row: ' + on.mid);
  assert.equal(on.midCard, 0, 'what stands in a slide is carried by it');
  assert.ok(!(off.mid[0] < -100 && off.mid.every((x, j) => j === 0 || x - off.mid[j - 1] === 300)), 'with the rule off the first press is played the old way: ' + off.mid);
  console.log('ok test-gallery-own-glide-first');
} finally { await b.close(); }
