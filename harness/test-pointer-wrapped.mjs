// Webflow's own way of building a custom pointer: a fixed layer that ignores the pointer and stays hidden until the
// pointer is over one section, with the follower as a plain child of it that a transform moves (and not always as far
// as the pointer goes). Brandworks' "view projects" circle over its video carousel and the dot over each of its 16
// project pictures were missing from the copy, where the arrow is hidden too (first Webflow round, 2026-12-10).
// The recorder finds them, where they show, and how far they travel; the stand-in plays that.
// Usage: node test-pointer-wrapped.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'webflow';
const { pointerFollowers } = await import('./capture.mjs');
const { POINTER_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0}
#top{height:150px}#sec{height:400px;background:#eef;cursor:none}
.row{display:flex;gap:40px;height:300px;margin-top:900px}.box{flex:1;background:#fee;cursor:none}
.layer{position:fixed;inset:0;pointer-events:none;display:flex;opacity:0;z-index:9}
.circle{width:80px;height:80px;border-radius:50%;background:#06c;pointer-events:none}
.dot{width:20px;height:20px;background:#000;pointer-events:none}</style></head><body>
<div id="top"></div><section id="sec"></section>
<div class="row"><div class="box"></div><div class="box"></div><div class="box"></div></div><div style="height:900px"></div>
<div class="layer" id="l1" style="transform:scale3d(0,0,1);opacity:0"><div class="circle" style="transform:translate3d(10vw,10vh,0)"></div></div>
<div class="layer" id="l2" style="transform:scale3d(0,0,1);opacity:0"><div class="dot" style="transform:translate3d(10vw,10vh,0)"></div></div>
<script id="site">
addEventListener('mousemove', function (e) { document.querySelector('.circle').style.transform = 'translate3d(' + (0.75 * e.clientX + 100) + 'px,' + e.clientY + 'px,0)';
  document.querySelector('.dot').style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)'; });
function wire(t, l) { t.addEventListener('mouseenter', function () { l.style.transform = 'scale3d(1,1,1)'; l.style.opacity = '1'; }); t.addEventListener('mouseleave', function () { l.style.transform = 'scale3d(0,0,1)'; l.style.opacity = '0'; }); }
wire(document.getElementById('sec'), document.getElementById('l1'));
[].forEach.call(document.querySelectorAll('.box'), function (b) { wire(b, document.getElementById('l2')); });
</script></body></html>`;

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.setContent(SITE);
  const found = await pointerFollowers(page);
  const marks = await page.evaluate(() => ({ circle: document.querySelector('.circle').getAttribute('data-pv-pointer'), dot: document.querySelector('.dot').getAttribute('data-pv-pointer'), sec: document.getElementById('sec').getAttribute('data-pv-ptrig'), boxes: [...document.querySelectorAll('.box')].map((b) => b.getAttribute('data-pv-ptrig')) }));
  assert.ok(marks.circle && marks.dot, 'both followers are found: ' + JSON.stringify(found));
  const c = JSON.parse(marks.circle), d = JSON.parse(marks.dot);
  assert.equal(c.wrap, 1, 'the layer around the circle is what shows and hides it');
  assert.ok(Math.abs(c.ax - 0.75) < 0.04 && Math.abs(c.bx - 100) < 12, `the circle travels three quarters as far as the pointer (${c.ax}, ${c.bx})`);
  assert.equal(d.ax, undefined, 'the dot goes as far as the pointer');
  assert.equal(marks.sec, c.on, 'the section shows the circle');
  assert.ok(marks.boxes.every((b) => b === d.on), 'every like box shows the dot: ' + marks.boxes);
  // The copy: the page as saved, the site's script gone, ours instead.
  const html = (await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', POINTER_SCRIPT + '</body>');
  const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await copy.setContent(html);
  const at = (sel) => copy.evaluate((sel) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(), cs = getComputedStyle(e), ps = getComputedStyle(e.parentElement); return { x: r.left, y: r.top, w: r.width, shown: r.width > 2 && cs.visibility !== 'hidden' && +ps.opacity > 0.5 }; }, sel);
  await copy.mouse.move(600, 60, { steps: 3 });
  assert.equal((await at('.circle')).shown, false, 'the circle is hidden away from its section');
  await copy.mouse.move(400, 300, { steps: 3 }); await copy.mouse.move(800, 400, { steps: 3 }); await sleep(50);
  let p = await at('.circle');
  assert.ok(p.shown && Math.abs(p.x - 700) < 6 && Math.abs(p.y - 400) < 6, 'over the section the circle shows where the site put it: ' + JSON.stringify(p));
  await copy.mouse.move(600, 60, { steps: 3 }); await sleep(50);
  assert.equal((await at('.circle')).shown, false, 'and hides again on the way out');
  await copy.evaluate(() => scrollTo(0, 900)); await sleep(100);
  for (const k of [0, 2]) {
    const b = await copy.evaluate((k) => { const r = document.querySelectorAll('.box')[k].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, k);
    await copy.mouse.move(b.x - 20, b.y - 10, { steps: 2 }); await copy.mouse.move(b.x, b.y, { steps: 2 }); await sleep(50);
    p = await at('.dot');
    assert.ok(p.shown && Math.abs(p.x - b.x) < 6 && Math.abs(p.y - b.y) < 6, `the dot shows over box ${k}: ` + JSON.stringify([p, b]));
  }
  console.log('pointer wrapped: ok');
} finally { await browser.close(); }
process.exit(0);
