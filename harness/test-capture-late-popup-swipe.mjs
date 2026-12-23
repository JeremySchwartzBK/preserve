// A pop-up that comes up after pop-ups were set aside is set aside before a slideshow is tried with the pointer.
// Teale's cookie notice (Axeptio, drawn inside a component) shows about five seconds after the page loads; on a phone
// it covers the whole window, so the swipe test on the testimonial slideshow under it read "not under the pointer",
// the copy's slideshow was saved as one that cannot be dragged, and the check, which finds the live one moving under
// a drag, held the copy (gallery-drag-broken; Webflow clean test, 2026-12-23). PRESERVE_OFF=promosLate
// Usage: node test-capture-late-popup-swipe.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');

const W = 900, N = 3;
const html = `<!doctype html><body style="margin:0"><section style="padding:40px 0">
<div class="w-slider" id="g" style="position:relative;width:${W}px;height:420px;margin:0 auto">
<div class="w-slider-mask" style="position:relative;height:100%;overflow:hidden;white-space:nowrap">
${Array.from({ length: N }, (_, j) => `<div class="w-slide" style="transform:translateX(0px);display:inline-block;vertical-align:top;white-space:normal;width:${W}px;height:100%;background:hsl(${j * 80},50%,80%)"><div class="grid" style="display:flex;gap:20px;padding:20px;height:380px">
<div class="box" style="flex:0 0 240px;background:hsl(${j * 80},60%,45%)"></div>
<p class="quote" style="flex:1;margin:0;font:20px/1.5 serif">${`Words of the review number ${j + 1} go on and on across the slide. `.repeat(12).split(' ').map((w) => `<span>${w}</span>`).join(' ')}</p></div></div>`).join('')}
</div>
<div class="w-slider-arrow-left" role="button" aria-label="previous slide" style="position:absolute;left:0;top:190px;width:40px;height:40px;background:#000"></div>
<div class="w-slider-arrow-right" role="button" aria-label="next slide" style="position:absolute;right:0;top:190px;width:40px;height:40px;background:#000"></div>
</div></section><script>
var i = 0, sl = [].slice.call(document.querySelectorAll('.w-slide'));
function place() { sl.forEach(function (e) { e.style.transition = 'transform .3s'; e.style.transform = 'translateX(' + (-i * ${W}) + 'px)'; }); }
document.querySelector('.w-slider-arrow-right').onclick = function () { i = (i + 1) % ${N}; place(); };
document.querySelector('.w-slider-arrow-left').onclick = function () { i = (i + ${N - 1}) % ${N}; place(); };
var on = false, last = 0;
document.addEventListener('mousedown', function (e) { on = true; last = e.clientX; });
document.addEventListener('mousemove', function (e) { if (!on) return; var d = e.clientX - last; last = e.clientX;
  if (Math.abs(d) > 40 && String(getSelection()) === '' && e.target.closest('#g')) { i = (i + (d < 0 ? 1 : ${N - 1})) % ${N}; place(); on = false; } });
document.addEventListener('mouseup', function () { on = false; });
document.addEventListener('mouseout', function () { on = false; });
</script></body>`;

const WALL = `<div id="holder"><div id="mount"></div></div><script>setTimeout(function () { document.querySelector('#mount').attachShadow({ mode: 'open' }).innerHTML = '<div style="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.4)"><div style="position:absolute;left:20px;right:20px;bottom:20px;height:300px;background:#fff"><a>Continue without consent</a><p>When you visit this website, cookies are stored on your computer.</p><button>Accept</button><button>Decline</button></div></div>'; }, 600);</scr` + `ipt>`;
const b = await launch();
const run = async (off) => { if (off) process.env.PRESERVE_OFF = 'promosLate'; else delete process.env.PRESERVE_OFF;
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await page.setContent(html.replace('</body>', WALL + '</body>')); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { watchMs: 1500, maxSteps: 8, maxMs: 20000 });
  const marked = await page.evaluate(() => document.querySelector('#mount').hasAttribute('data-preserve-promo'));
  await page.close(); return { strip: out[0] && out[0].strip, marked }; };
const off = await run(true);
assert.equal(off.strip && off.strip.dragError, 'not under the pointer', 'with the rule off the notice covers the slideshow: ' + JSON.stringify(off));
const on = await run(false);
assert.ok(on.marked, 'the late notice is marked');
assert.ok(on.strip && !on.strip.dragError && (on.strip.swipe || on.strip.drag), 'the slideshow is tried and moves under the pointer: ' + JSON.stringify(on));
await b.close();
console.log('ok: a pop-up that comes up late is set aside before a slideshow is tried with the pointer');
process.exit(0);
