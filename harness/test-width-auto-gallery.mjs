// Where a slideshow that plays by itself stands is its own doing, not the window's: Little Big Bikes' row of review
// cards moves on every five seconds, each width the width pass visited found it somewhere else, that was written
// down as "at 1024 the strip sits 2790 px along", and the copy opened there on other cards than the live page
// (Shopify working set, 2026-12-23). The moving parts of a self-playing slideshow of ours are left out of the width
// tables. Made-up page: a strip that stands elsewhere at every width but the first. (Somewhere else at each: one same
// place at all of them is the answer to a resize, and left out by resizeNotWidth since 2026-12-30.)
// Usage: node test-width-auto-gallery.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { widthSizes } = await import('./capture.mjs');

const SITE = (auto) => `<!doctype html><body style="margin:0"><style>#row{overflow:hidden;width:100%}#strip{display:flex;width:4000px}.card{flex:0 0 200px;height:200px;background:#ccd;margin:4px}</style>
<div id="row" data-pv-gal='{"id":1,"auto":${auto},"steps":[]}'><div id="strip" data-pv-gi="0" style="transform: translateX(0px);">${'<div class="card">Card</div>'.repeat(12)}</div></div><p>Words under the row</p>
<script>var w0=innerWidth;addEventListener('resize',function(){document.getElementById('strip').style.transform='translateX('+(innerWidth===w0?0:-Math.round(innerWidth/2))+'px)'});</script></body>`;
const browser = await launch();
try {
  const run = async (auto, off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE(auto) }));
    await live.goto('https://site.test/'); await sleep(200);
    await widthSizes(live, 'desktop');
    const t = await live.evaluate(() => document.getElementById('strip').getAttribute('data-pv-ws'));
    await live.close(); return t;
  };
  assert.ok(!/transform/.test(await run(5000) || ''), 'a self-playing slideshow\'s strip is not tabled by width');
  assert.ok(/transform/.test(await run(5000, 'autoGalleryOwn') || ''), 'without the rule its place is written down as following the window (the old behaviour)');
  // Which slide of a fading one shows is its turn's doing too.
  const fade = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await pg.setContent(`<!doctype html><body style="margin:0"><div data-pv-gal='{"id":1,"auto":5000,"steps":[]}'><div id="s" data-pv-gi="0" style="opacity:1;height:200px">Quote</div></div><script>var w0=innerWidth;addEventListener('resize',function(){document.getElementById('s').style.opacity=innerWidth===w0?1:innerWidth<w0?0:.5})</script></body>`);
    await widthSizes(pg, 'desktop'); const t = await pg.evaluate(() => document.getElementById('s').getAttribute('data-pv-ws')); await pg.close(); return t || '';
  };
  assert.ok(!/opacity/.test(await fade()), 'which slide shows is not tabled by width');
  assert.ok(/opacity/.test(await fade('autoGalleryFade')), 'without the rule it is');
  assert.ok(/transform/.test(await run(0) || ''), 'a slideshow that only moves when pressed keeps its width table');
  delete process.env.PRESERVE_OFF;
  // Photos a layout script glides to their new places when the window changes (Masonry: a tenth of a second, then
  // 0.4 s; Outpace's collage, 2026-12-27): each is read once it has arrived, and its place follows the window.
  const GLIDE = `<!doctype html><body style="margin:0"><style>#m{position:relative;height:300px}.i{position:absolute;top:0;width:25%;height:200px;background:#246}</style><div id="m">${[0, 1, 2, 3].map((i) => `<div class="i" style="position:absolute;left:0px;top:0px"></div>`).join('')}</div>
<script>var I=[].slice.call(document.querySelectorAll('.i')),t;function lay(first){var w=innerWidth/4;I.forEach(function(e,i){var x0=e.offsetLeft,x=Math.round(w*i);if(first||x===x0){e.style.left=x+'px';return}
e.style.transitionProperty='transform';e.style.transitionDuration='.4s';e.style.left=x+'px';e.style.transform='translate3d('+(x0-x)+'px,0,0)';e.offsetWidth;e.style.transitionProperty='none';e.offsetWidth;e.style.transitionProperty='transform';e.style.transform='';
e.ontransitionend=function(){e.style.transitionProperty='';e.style.transitionDuration=''}})}lay(true);addEventListener('resize',function(){clearTimeout(t);t=setTimeout(lay,100)})</script></body>`;
  const collage = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await pg.setContent(GLIDE); await widthSizes(pg, 'desktop'); delete process.env.PRESERVE_OFF;
    const r = await pg.evaluate(() => [...document.querySelectorAll('.i')].map((e) => JSON.parse(e.getAttribute('data-pv-ws') || '{}'))); await pg.close(); return r;
  };
  const moved = await collage();
  assert.deepEqual(moved[1].left, [[1024, '256px'], [2560, '640px']], 'the second photo stands a quarter of the window along: ' + JSON.stringify(moved[1]));
  assert.ok(!moved.some((o) => 'transition-property' in o), 'and nothing of the glide itself is written down');
  assert.ok((await collage('widthsWaitGlide')).some((o) => 'transition-property' in o), 'with the rule off the glide is, as before');
  // A Swiper slideshow that plays by itself: which slide is shown is its turn's, a slide's width is the window's
  // (Bumbede, 2026-12-27).
  const SW = `<!doctype html><body style="margin:0"><div id="b" class="swiper-initialized"><div class="swiper-wrapper" style="transform:translate3d(0px,0px,0px)"><div id="s" style="height:200px;width:1440px;opacity:1">One</div></div></div>
<script>var b=document.getElementById('b');b.swiper=SWIPER;var n=0;addEventListener('resize',function(){var e=document.getElementById('s');e.style.width=innerWidth+'px';e.style.opacity=innerWidth===1440?1:innerWidth<1440?0:.5})</script></body>`;
  const OWN = '{params:{autoplay:{delay:5000}},autoplay:{running:true}}', THEME = '{params:{autoplay:{enabled:false}}};b.__pvSwSelf=6200;({})';
  const slide = async (off, sw = OWN) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await pg.setContent(SW.replace('SWIPER', sw)); await widthSizes(pg, 'desktop'); delete process.env.PRESERVE_OFF;
    const r = await pg.evaluate(() => JSON.parse(document.getElementById('s').getAttribute('data-pv-ws') || '{}')); await pg.close(); return r;
  };
  const [on, was] = [await slide(), await slide('swiperTurnsNotWidths')];
  assert.ok(on.width && !on.opacity, "a slide's width is kept and whether it is shown is not: " + JSON.stringify(on));
  const theme = await slide('', THEME);
  assert.ok(theme.width && !theme.opacity, 'the same for one the theme turns on its own timer: ' + JSON.stringify(theme));
  assert.ok(was.opacity, 'with the rule off it is, as before');
  // A slideshow that does nothing about a window that changes while its slide is on the way (Flickity): it is told
  // again once it stands still, so its height is kept at every width (Grundig's hero, 2026-12-28).
  const FL = `<!doctype html><body style="margin:0"><div data-pv-gal='{"id":1,"auto":900,"steps":[]}'><div id="v" style="height:360px;overflow:hidden;position:relative"><div id="r" data-pv-gi="0" style="transform:translateX(0px)">Slide</div></div></div>
<script>var going=false,t,r=document.getElementById('r'),v=document.getElementById('v');addEventListener('resize',function(){clearTimeout(t);t=setTimeout(function(){if(!going)v.style.height=innerWidth/4+'px'},100)});
setInterval(function(){going=true;var s=performance.now();(function f(){var k=Math.min(1,(performance.now()-s)/550);r.style.transform='translateX('+(-500*k)+'px)';if(k<1)requestAnimationFrame(f);else going=false})()},900)</script></body>`;
  const tall = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await pg.setContent(FL); await widthSizes(pg, 'desktop'); delete process.env.PRESERVE_OFF;
    const r = await pg.evaluate(() => JSON.parse(document.getElementById('v').getAttribute('data-pv-ws') || '{}').height); await pg.close(); return r;
  };
  const kept = await tall(), right = [[1024, '256px'], [2560, '640px']];
  assert.deepEqual(kept, right, 'the height follows the window: ' + JSON.stringify(kept));
  assert.notDeepEqual(await tall('widthsWhileStill'), right, 'with the rule off a width passed over mid-slide spoils it');
  console.log('width auto gallery: ok');
} finally { await browser.close(); }
