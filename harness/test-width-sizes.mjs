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
  // A wall laid in rows of one height, each row holding as many photos as fit: a photo changes rows at many widths,
  // and one that did so at more than two was left at its place for the capture width, over its neighbours
  // (2026-12-30). Every photo stands where the live page has it, at each width visited.
  {
    const ROWS = `<!doctype html><body><style>body{margin:0}#w3{position:relative}#w3 figure{position:absolute;margin:0;background:#678}</style><div id="w3">${'<figure></figure>'.repeat(24)}</div><script>
var R=[1.5,.7,1.5,.8,1.5,.66,.7,1.1,1.45,1.5,1.5,1.5,.9,1.5,1.4,.7,1.5,1.2,.75,1.5,1.5,.8,1.3,1.5];
function lay(){var w=document.documentElement.clientWidth,F=document.querySelectorAll('#w3 figure'),i=0,y=0;while(i<R.length){var j=i,sum=0;while(j<R.length&&(sum+=R[j++])*300<w);var h=j<R.length||sum*300>=w?w/sum:300,x=0;for(;i<j;i++){F[i].style.width=(R[i]*h).toFixed(2)+'px';F[i].style.height=h.toFixed(2)+'px';F[i].style.transform='matrix(1, 0, 0, 1, '+x.toFixed(2)+', '+y.toFixed(2)+')';x+=R[i]*h}y+=h}}
lay();addEventListener('resize',lay);</script></body>`;
    const seen = () => [...document.querySelectorAll('#w3 figure')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top].map(Math.round); });
    const wallCopy = async (off) => {
      if (off) process.env.PRESERVE_OFF = 'wsWallPlaces';
      const l = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await l.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: ROWS })); await l.goto('https://site.test/'); await sleep(200);
      await widthSizes(l, 'desktop'); delete process.env.PRESERVE_OFF;
      const html = await l.evaluate(() => { document.querySelectorAll('script').forEach((x) => x.remove()); return document.documentElement.innerHTML; });
      const c = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await c.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html>${html}${WIDTH_SIZES_SCRIPT}` })); await c.goto('https://copy.test/');
      const t = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await t.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: ROWS })); await t.goto('https://site.test/');
      const wrong = {}; for (const w of [1024, 1280, 1440, 1728, 1920]) { await c.setViewportSize({ width: w, height: 900 }); await t.setViewportSize({ width: w, height: 900 }); await sleep(200); const a = await c.evaluate(seen), b = await t.evaluate(seen); wrong[w] = a.filter((p, i) => Math.abs(p[0] - b[i][0]) > 3 || Math.abs(p[1] - b[i][1]) > 3).length; }
      await Promise.all([l, c, t].map((p) => p.close())); return wrong;
    };
    assert.deepEqual(await wallCopy(false), { 1024: 0, 1280: 0, 1440: 0, 1728: 0, 1920: 0 }, 'every photo of the wall in its own place');
    const off = await wallCopy(true); assert.ok(off[1024] > 0, 'with the switch off some lie over others: ' + JSON.stringify(off));
  }
  // A wall whose script gives each picture the width of its box, written now as "100%", now in pixels (a pixel more,
  // by its own rounding), in no order, and lays the wall out again after the width pass: the pictures were saved at
  // the pixels of the capture width inside boxes that follow the window (60-site test, 2026-12-27). Each picture
  // whose box follows the window is saved at "100%"; a picture with a width of its own is left alone.
  // PRESERVE_OFF=wsFullMeasured
  const WALL = `<!doctype html><body><style>body{margin:0}#w2{position:relative;height:900px}#w2 figure{position:absolute;margin:0;overflow:hidden}#w2 img{display:block;height:auto!important;aspect-ratio:1/1;background:#678}</style>
<div id="w2">${Array.from({ length: 6 }, (_, i) => `<figure><img id="i${i}"></figure>`).join('')}<figure><img id="icon" style="width:40px"></figure></div><script>
var turn=0;function lay(){turn++;var w=document.documentElement.clientWidth,cw=Math.floor((w-80)/3);[].forEach.call(document.querySelectorAll('#w2 figure'),function(f,i){f.style.width=cw+'px';f.style.transform='translate('+(20+(i%3)*(cw+20))+'px,'+Math.floor(i/3)*(cw+20)+'px)';var im=f.firstChild;if(im.id!=='icon')im.style.width=(i*7+turn*3)%5<2?'100%':(cw+1)+'px'})}
lay();addEventListener('resize',lay);</script></body>`;
  const { wsFullAtSave } = await import('./capture.mjs');
  const wall = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await pg.route('https://wall.test/**', (r) => r.fulfill({ contentType: 'text/html', body: WALL }));
    await pg.goto('https://wall.test/'); await sleep(300);
    await widthSizes(pg, 'desktop');
    await pg.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(100);
    const n = off ? 0 : await pg.evaluate(wsFullAtSave);
    const out = await pg.evaluate(() => ({ imgs: [...document.querySelectorAll('#w2 img:not(#icon)')].map((e) => e.style.width), icon: document.getElementById('icon').style.width, box: document.querySelector('#w2 figure').hasAttribute('data-pv-ws') }));
    delete process.env.PRESERVE_OFF; await pg.close(); return { n, ...out };
  };
  const w1 = await wall();
  assert.ok(w1.box, 'the boxes follow the window');
  assert.deepEqual(w1.imgs, Array(6).fill('100%'), 'every picture is saved at the width of its box: ' + JSON.stringify(w1));
  assert.equal(w1.icon, '40px', 'a picture with a width of its own keeps it');
  const w0 = await wall('wsFullMeasured');
  assert.ok(w0.imgs.some((v) => /px$/.test(v)), 'with the rule off some stay in pixels, as before: ' + JSON.stringify(w0.imgs));

  // A photo a loader fits to its box in pixels. At 1440 it matches the box across, which says nothing of where it is
  // held; at 1024 it is wider than the box and held at its left edge (#left) or its middle (#mid). The saved mark takes
  // the cut from there. PRESERVE_OFF=fitSeen
  const FIT = `<!doctype html><body><style>body{margin:0}.b{position:relative;overflow:hidden;height:700px;width:100%}</style>
<div class="b"><img id="left"></div><div class="b"><img id="mid"></div><script>
function fit(){var w=document.documentElement.clientWidth,s=Math.max(w/1440,.8);['left','mid'].forEach(function(id){var e=document.getElementById(id),iw=1440*s;
e.style.cssText='position:relative;left:'+(id==='mid'?(w-iw)/2:0)+'px;top:0px;width:'+iw+'px;height:'+960*s+'px'})}
fit();addEventListener('resize',fit);</script></body>`;
  const { snapshotDom } = await import('./capture.mjs');
  const cut = async (off) => {
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await pg.route('https://fit.test/**', (r) => r.fulfill({ contentType: 'text/html', body: FIT }));
    await pg.goto('https://fit.test/'); await sleep(200);
    await widthSizes(pg, 'desktop');
    if (off) await pg.evaluate(() => { window.__pvNoFitSeen = 1; });
    await pg.evaluate(snapshotDom);
    const out = await pg.evaluate(() => ['left', 'mid'].map((id) => document.getElementById(id).getAttribute('data-pv-fit'))); await pg.close(); return out;
  };
  assert.deepEqual(await cut(), ['cover 0% 0%', 'cover 50% 0%'], 'cut where the narrower window showed it');
  assert.deepEqual(await cut(true), ['cover 50% 0%', 'cover 50% 0%'], 'with the rule off both are taken as centred');

  // The room a template leaves above the page for a bar it pins at narrower widths only, written on the body.
  // PRESERVE_OFF=bodyRoom
  const ROOM = `<!doctype html><body><style>body{margin:0}#bar{position:fixed;top:0;left:0;right:0;height:76px;background:#234;display:none}@media(max-width:1200px){#bar{display:block}}main{height:2000px}</style><div id="bar"></div><main>Page</main><script>
function room(){var b=document.getElementById('bar');document.body.style.marginTop=b.offsetHeight?b.offsetHeight+'px':''}room();addEventListener('resize',room);</script></body>`;
  const room = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await pg.route('https://room.test/**', (r) => r.fulfill({ contentType: 'text/html', body: ROOM }));
    await pg.goto('https://room.test/'); await sleep(200); await widthSizes(pg, 'desktop'); delete process.env.PRESERVE_OFF;
    const html = (await pg.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', WIDTH_SIZES_SCRIPT + '</body>'); await pg.close();
    const c = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await c.setContent(html); const out = [];
    for (const w of [1440, 1024, 1440]) { await c.setViewportSize({ width: w, height: 900 }); await sleep(120); out.push(await c.evaluate(() => document.querySelector('main').getBoundingClientRect().top)); }
    await c.close(); return out;
  };
  assert.deepEqual(await room(), [0, 76, 0], 'the copy leaves the room where the live page does');
  assert.deepEqual(await room('bodyRoom'), [0, 0, 0], 'with the rule off the bar covers the page');

  // A list that hides its items whenever the window changes and brings them back a second later (.gone, and opacity on
  // the last), beside one the site hides in windows under 1200 only (.small). PRESERVE_OFF=resizeNotWidth
  const LIST = `<!doctype html><body><style>.gone,.small{visibility:hidden}</style><p id="a">A</p><p id="b">B</p><p id="c">C</p><script>
var a=document.getElementById('a'),b=document.getElementById('b'),c=document.getElementById('c'),t;function small(){c.classList.toggle('small',innerWidth<1200)}small();
addEventListener('resize',function(){small();a.className='gone';b.style.opacity='0';clearTimeout(t);t=setTimeout(function(){a.className='';b.style.opacity=''},700)});</script></body>`;
  const list = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await pg.route('https://list.test/**', (r) => r.fulfill({ contentType: 'text/html', body: LIST }));
    await pg.goto('https://list.test/'); await sleep(200); await widthSizes(pg, 'desktop'); delete process.env.PRESERVE_OFF;
    const out = await pg.evaluate(() => ['a', 'b', 'c'].map((i) => Object.keys(JSON.parse(document.getElementById(i).getAttribute('data-pv-ws') || '{}')).filter((k) => k !== '~').join())); await pg.close(); return out;
  };
  assert.deepEqual(await list(), ['', '', '.small'], 'only the mark that follows the window is kept');
  assert.deepEqual(await list('resizeNotWidth'), ['', '', '.small'], 'looking again a second later is enough by itself here');
  assert.equal((await list('resizeNotWidth,marksStand'))[0], '.gone', 'with both rules off the resize is taken for the width');
  assert.equal((await list('marksStand'))[0], '', 'and a mark at every width but ours is left out without a second look');
} finally { await browser.close(); }
console.log('width sizes: ok');
