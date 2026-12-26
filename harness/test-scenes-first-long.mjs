// A headline that rolls to its next word every few seconds, on the first screen, is found by the scene recorder even
// when it does not move in the recorder's first short look. That look (700 ms) left a screen at once when nothing
// moved, and Archtober's desktop word roller (a step every 5 s) was missed there and found on the phone layout; the
// copy's desktop headline stood still (Webflow thread, 2026-12-26). The first screen is watched 6.5 s and never left
// early. Other platforms only. PRESERVE_OFF=sceneFirstLong. Made-up page: the roller starts its round 2.5 s after the
// recorder first moves the pointer, so its first step falls after the short look and inside the long one.
// Usage: node test-scenes-first-long.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { scenes } = await import('./capture.mjs');
const html = `<!doctype html><body style="margin:0"><div id="hero" style="width:800px;height:300px;overflow:hidden;position:relative">
<div id="mover" style="position:absolute;left:0;top:0;width:800px">${['Design', 'Build'].map((w) => `<h1 style="height:100px;margin:0;font:64px sans-serif">${w}</h1>`).join('')}</div></div>
<div style="height:2000px"></div><script>
var go = false; addEventListener('mousemove', function () { if (go) return; go = true; setTimeout(function () { var k = 0;
  function step() { k = (k + 1) % 2; var m = document.getElementById('mover'), t0 = performance.now(), y0 = parseFloat(m.style.transform.replace(/[^-\\d.]/g, '') || 0), y1 = -100 * k;
    (function f() { var q = Math.min(1, (performance.now() - t0) / 400); m.style.transform = 'translateY(' + (y0 + (y1 - y0) * q) + 'px)'; if (q < 1) requestAnimationFrame(f); })(); }
  step(); setInterval(step, 5000); }, 2500); });
</script></body>`;
const b = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'sceneFirstLong'; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 900, height: 600 } });
    await p.setContent(html);
    const r = await scenes(p, { watchMs: 30000, maxScreens: 1 });
    const kept = await p.evaluate(() => !!document.querySelector('#hero[data-pv-scene], #hero [data-pv-scene]'));
    await p.close(); return { kept, boxes: r.boxes, left: r.left };
  };
  const on = await run(false), off = await run(true);
  if (process.env.DBG) console.log(JSON.stringify({ on, off }));
  assert.equal(on.kept, true, 'the rolling headline is kept as a scene');
  assert.equal(off.boxes, 0, 'with the rule off the first screen is left after the short look');
  console.log('ok test-scenes-first-long');
} finally { delete process.env.PRESERVE_OFF; await b.close(); }
process.exit(0);
