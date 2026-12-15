// Parts whose sizes the site's own script works out from the window (a photo wall's columns, a section's curved edge)
// follow the visitor's window in the copy too (capture.mjs widthSizes + build.mjs WIDTH_SIZES_SCRIPT), instead of
// standing at the sizes of the capture window. A grid that goes from two columns to three keeps its jump; a part that
// keeps moving by itself is left alone. Found by eye on the Dec 15 spot check (galleries with an empty band beside
// them on a wide screen, two cards across where the live page shows three).
// Usage: node test-width-sizes.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { widthSizes, wsTable } from './capture.mjs';
import { WIDTH_SIZES_SCRIPT } from './build.mjs';

assert.deepEqual(wsTable([[1024, '512px'], [1280, '640px'], [1440, '720px'], [1920, '960px']]), [[1024, '512px'], [1920, '960px']], 'widths on the line between their neighbours are left out');
assert.equal(wsTable([[1512, '30.4577%'], [1632, '30.5556%'], [1728, '30.8176%'], [1920, '30.9237%'], [2560, '31.1111%']]).length, 5, 'a curve in percent keeps its points: a third of a percent of a wide row is pixels');
assert.deepEqual(wsTable([[1024, '46.8%'], [1280, '47.4%'], [1440, '47.7%'], [1536, '47.9%'], [1632, '30.6%'], [1728, '30.8%'], [1920, '31.0%']]).filter((r) => r[2]).map((r) => r[0]), [1536], 'a jump is marked on the width it starts from');

const BODY = `<style>body{margin:0}#wall{position:relative}#wall figure{position:absolute;margin:0;background:#888}#edge{display:block;width:100%;height:80px}</style>
<div id="wall">${Array.from({ length: 6 }, (_, i) => `<figure id="f${i}"></figure>`).join('')}</div>
<svg id="edge" preserveAspectRatio="none"><path id="curve" fill="#246"></path></svg>
<div id="lazy" style="width:720px;height:10px;background:#3c3"></div><div id="spin" style="width:40px;height:40px;background:#c33"></div><p id="plain" style="margin-top:12px">Words</p>`;
const SITE = `<!doctype html><body>${BODY}<script>
function lay(){var w=document.documentElement.clientWidth,cols=w>=1600?3:2,gap=20,cw=(w-gap*(cols+1))/cols;
[].forEach.call(document.querySelectorAll('#wall figure'),function(f,i){if(i%cols===0)f.style.outlineStyle='dashed';else f.style.removeProperty('outline-style');f.style.width=cw+'px';f.style.height=cw*0.75+'px';f.style.transform='translate('+(gap+(i%cols)*(cw+gap))+'px, '+(Math.floor(i/cols)*(cw*0.75+gap))+'px)'});
document.getElementById('wall').style.height=Math.ceil(6/cols)*(cw*0.75+gap)+'px';
document.getElementById('edge').setAttribute('viewBox','0 0 '+w+' 80');
document.getElementById('curve').setAttribute('d','M0,80 L0,'+(w*0.03).toFixed(2)+' Q'+w/2+',0 '+w+','+(w*0.03).toFixed(2)+' L'+w+',80 Z')}
lay();addEventListener('resize',lay);var widest=1440;addEventListener('resize',function(){var w=document.documentElement.clientWidth;if(w>widest){widest=w;document.getElementById('lazy').style.width=w/2+'px'}});var a=0;setInterval(function(){a+=7;document.getElementById('spin').style.transform='rotate('+a+'deg)'},100);</script></body>`;
const look = () => { const b = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n)); }; return { figs: [...document.querySelectorAll('#wall figure')].map(b), first: [...document.querySelectorAll('#wall figure')].map((f) => (f.style.outlineStyle === 'dashed' ? 1 : 0)), wall: b(document.getElementById('wall')), d: document.getElementById('curve').getAttribute('d').match(/-?\d*\.?\d+/g).map((n) => Math.round(n)), plain: b(document.getElementById('plain'))[1] }; };

const browser = await launch();
try {
  const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await live.goto('https://site.test/'); await sleep(300);
  const info = await widthSizes(live, 'desktop');
  assert.equal(live.viewportSize().width, 1440, 'the window is back at its own width');
  assert.equal(info.parts, 9, 'six figures, their holder, the edge and its curve carry a table');
  assert.ok(info.moving >= 1, 'the part that turns by itself is seen as moving');
  const marks = await live.evaluate(() => ({ spin: document.getElementById('spin').hasAttribute('data-pv-ws'), plain: document.getElementById('plain').hasAttribute('data-pv-ws'), f: JSON.parse(document.getElementById('f2').getAttribute('data-pv-ws')) }));
  assert.equal(marks.spin, false, 'and is left alone');
  assert.equal(info.putBack, 1, 'a size the tour changed for good is put back');
  assert.equal(await live.evaluate(() => document.getElementById('lazy').style.width), '720px', 'as it stood before the tour');
  assert.equal(marks.plain, false, 'a written value that never follows the window gets no table');
  const jumps = marks.f.width.filter((r) => r[2]).map((r) => r[0]);
  assert.equal(jumps.length, 1, 'one jump in the figure widths');
  const after = marks.f.width[marks.f.width.findIndex((r) => r[2]) + 1][0];
  assert.ok(jumps[0] < 1600 && after >= 1600 && after - jumps[0] <= 40, `the jump from two columns to three is placed near 1600 (${jumps[0]}-${after})`);
  // The copy: the page as saved (its scripts gone), plus our script.
  const saved = await live.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.body.innerHTML; });
  const copy = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await copy.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body>${saved}${WIDTH_SIZES_SCRIPT}</body>` }));
  await copy.goto('https://copy.test/');
  const near = (a, b, what) => { const x = JSON.stringify(a).match(/-?\d+/g).map(Number), y = JSON.stringify(b).match(/-?\d+/g).map(Number); assert.equal(x.length, y.length, what); x.forEach((n, i) => assert.ok(Math.abs(n - y[i]) <= 2, `${what}: ${n} vs ${y[i]} (${JSON.stringify(a)} / ${JSON.stringify(b)})`)); };
  for (const w of [1440, 1100, 1500, 1728, 2000, 2800]) {
    await live.setViewportSize({ width: w, height: 900 }); await copy.setViewportSize({ width: w, height: 900 }); await sleep(250);
    near(await copy.evaluate(look), await live.evaluate(look), `the copy matches the live page at ${w} wide`);
  }
  // A value something else has written since is no longer ours: a player of our own that moves a figure keeps it.
  await copy.evaluate(() => { document.getElementById('f1').style.transform = 'translate(7px, 7px)'; });
  await copy.setViewportSize({ width: 1300, height: 900 }); await sleep(250);
  const moved = await copy.evaluate(() => [document.getElementById('f1').style.transform, document.getElementById('f1').style.width, document.getElementById('f0').style.transform]);
  assert.equal(moved[0], 'translate(7px, 7px)', 'a figure another script moved is left where that script put it');
  assert.equal(moved[1], '620px', 'its width, which nothing else wrote, still follows the window');
  assert.equal(moved[2], 'translate(20px, 0px)', 'and its neighbours follow as before');
  // Nor is a value that no longer stands as saved when the copy opens (a part our build laid out its own way).
  const changed = await browser.newPage({ viewport: { width: 1728, height: 900 } });
  await changed.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body>${saved.replace(/(id="f3"[^>]*?)width: [\d.]+px/, '$1width: 99px')}${WIDTH_SIZES_SCRIPT}</body>` }));
  await changed.goto('https://copy.test/');
  assert.equal(await changed.evaluate(() => document.getElementById('f3').style.width), '99px', 'a value changed before the copy opened is left alone');
  const still = await browser.newPage({ viewport: { width: 1728, height: 900 } });
  await still.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body>${saved}${WIDTH_SIZES_SCRIPT}</body>` }));
  await still.goto('https://copy.test/');
  near(await still.evaluate(look), await live.evaluate(() => 0).then(async () => { await live.setViewportSize({ width: 1728, height: 900 }); await sleep(250); return live.evaluate(look); }), 'a copy opened in a wide window is right from the start');
} finally { await browser.close(); }
console.log('width sizes: ok');
