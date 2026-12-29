// A slideshow that plays by itself, found on a later slide: the recorder starts when it gets to it, so Betterment's
// hero was saved on its third slide while a visitor sees the first, and the check at other widths found 70% of the
// first screen different (custom-built sites, round 5, 2026-12-23). Its first dot names the slide a visitor sees first:
// the steps now start there and the page is saved on it. PRESERVE_OFF=galleryFirstSlide
// Its pause button sits in the dots' row, as on Betterment, and is left out of it. PRESERVE_OFF=pickerSkipPause
// Usage: node test-gallery-first-slide.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const slides = Array.from({ length: 4 }, (_, i) => `<div class="hs${i ? '' : ' on'}" style="background:hsl(${i * 80},60%,60%)">Offer ${i + 1}</div>`).join('');
const dots = Array.from({ length: 4 }, (_, i) => `<button class="dot${i ? '' : ' on'}" aria-label="Show slide ${i + 1}" onclick="show(${i});arm()"></button>`).join('');
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;height:3000px}.hero{position:relative;width:1000px;height:500px;margin:100px auto 0}
.hs{position:absolute;inset:0;opacity:0;transition:opacity .2s}.hs.on{opacity:1}.dots{position:absolute;bottom:10px;left:10px;z-index:3}.dot{width:14px;height:14px;margin:4px;border-radius:50%;border:0;background:#fff8}.dot.on{background:#fff}</style></head><body>
<div class="hero"><div class="track">${slides}</div><div class="dots"><button aria-label="Pause slideshow" onclick="clearInterval(t)">II</button><button aria-label="Previous slide" onclick="show((i+3)%4);arm()">‹</button>${dots}<button aria-label="Next slide" onclick="show((i+1)%4);arm()">›</button></div></div>
<script>var i=0,t;function show(k){i=k;document.querySelectorAll('.hs').forEach(function(e,j){e.classList.toggle('on',j===k)});document.querySelectorAll('.dot').forEach(function(e,j){e.classList.toggle('on',j===k)})}
function arm(){clearInterval(t);t=setInterval(function(){show((i+1)%4)},3000)}arm();</script></body></html>`;
const b = await launch();
try {
  const rec = async (env) => {
    if (env) process.env.PRESERVE_OFF = env; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html);
    await p.evaluate(() => { show(2); arm(); });
    const all = await recordGalleries(p, { watchMs: 8000 });
    const r = all.find((x) => x.steps >= 4) || {};
    const first = await p.evaluate(() => { const g = document.querySelector('[data-pv-gal]'); const c = g && JSON.parse(g.getAttribute('data-pv-gal'));
      const k = c ? c.steps[0].findIndex((s) => /(^|\s)on(\s|$)/.test(s[0]) && true) : -1; return { k, cls: c ? c.steps[0].map((s) => s[0]) : null }; });
    await p.close(); return [r, first, all];
  };
  const [r, first, all] = await rec('');
  assert.equal(r.how, 'timer', 'recorded as one that plays by itself: ' + JSON.stringify(all));
  assert.ok(r.pick && r.pick.length === 4, 'its dots are kept: ' + JSON.stringify(r));
  assert.ok(r.first > 0, 'found on a later slide and turned: ' + JSON.stringify(r));
  assert.deepEqual(r.pick, [0, 1, 2, 3], 'the first dot now names the first step');
  assert.ok(first.cls.some((c) => /hs on/.test(c)) && /hs on/.test(first.cls.find((c) => /^hs/.test(c))), 'the first step shows the first slide: ' + JSON.stringify(first));
  // (The slide's own mark says the same since timerMarked, so both are off here.)
  const [r2] = await rec('galleryFirstSlide,timerMarked');
  assert.equal(r2.first, undefined, 'PRESERVE_OFF=galleryFirstSlide leaves it as found');
  const [r3] = await rec('pickerSkipPause');
  assert.equal(r3.pick, undefined, 'without leaving the pause button out, no dot is kept');
  console.log('gallery first slide: ok');
} finally { await b.close(); }
