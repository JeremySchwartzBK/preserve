// A finger swipe that starts on one of a slideshow's own arrows moves the slideshow. Webflow's slider lays its arrows
// over the left and right parts of the slide, seen or not, and a swipe from there moves the live slider; the copy
// ignored every touch that began on an arrow, so the right part of AI Fringe's quotes (arrows hidden) took no swipe on
// a phone (gallery-drag-broken, Webflow working set, 2026-12-25). A tap on the arrow still steps once, and a mouse
// press on an arrow stays the arrow's alone. window.__pvNoArrowSwipe switches it off.
// Usage: node test-gallery-swipe-from-arrow.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const SITE = `<script id="site">(function () {
  var sl = [].slice.call(document.querySelectorAll('.w-slide')), i = 0;
  var go = function (k) { i = (k + sl.length) % sl.length; sl.forEach(function (e) { e.style.transition = 'all, transform 500ms'; e.style.transform = 'translateX(' + (-300 * i) + 'px)'; }); };
  document.querySelector('.w-slider-arrow-right').addEventListener('click', function () { go(i + 1); });
  document.querySelector('.w-slider-arrow-left').addEventListener('click', function () { go(i - 1); });
})();</script>`;
const html = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><style>.w-slider{position:relative;width:420px;height:300px}.w-slider-mask{overflow:hidden;white-space:nowrap;height:300px}
.w-slide{display:inline-block;width:300px;height:300px;vertical-align:top}.w-slider-arrow-left,.w-slider-arrow-right{position:absolute;top:130px;width:40px;height:40px;cursor:pointer;background:#000}.w-slider-arrow-right{right:0}</style>
<div class="w-slider"><div class="w-slider-mask">${[0, 1, 2, 3, 4].map((j) => `<div class="w-slide" style="transition: all; transform: translateX(0px); opacity: 1;background:hsl(${j * 70},60%,60%)"><div class="card"><h3>Slide ${j + 1}</h3></div></div>`).join('')}</div>
<div class="w-slider-arrow-left" role="button" tabindex="0" aria-label="previous slide"></div><div class="w-slider-arrow-right" role="button" tabindex="0" aria-label="next slide"></div></div>${SITE}</body>`;

const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 800, height: 500 } });
  await page.setContent(html); await page.waitForTimeout(300);
  const out = await recordGalleries(page, { maxMs: 60000 });
  assert.ok(Array.isArray(out) && out.some((r) => r.strip), 'the slider is recorded as a strip: ' + JSON.stringify(out).slice(0, 300));
  // As the capture saves a strip that moves on a slide once a swipe is let go (strip.swipe).
  await page.evaluate(() => { const g = document.querySelector('[data-pv-gal]'), c = JSON.parse(g.getAttribute('data-pv-gal')); c.strip.swipe = 1; c.strip.drag = false; g.setAttribute('data-pv-gal', JSON.stringify(c)); });
  // In the copy the arrows lie unseen over the sides of the slide, as Webflow's do.
  const saved = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</style>', '.w-slider-arrow-left,.w-slider-arrow-right{top:0;width:110px;height:300px;opacity:0}</style>');
  const run = async (off) => {
    const ctx = await b.newContext({ viewport: { width: 800, height: 500 }, hasTouch: true });
    const c = await ctx.newPage();
    await c.setContent(saved.replace('</body>', (off ? '<script>window.__pvNoArrowSwipe=true</script>' : '') + GALLERY_SCRIPT + '</body>')); await c.waitForTimeout(300);
    const at = () => c.evaluate(() => { const m = document.querySelector('.w-slider-mask').getBoundingClientRect(); return [...document.querySelectorAll('.w-slide')].findIndex((e) => Math.abs(e.getBoundingClientRect().left - m.left) < 3); });
    const first = await at();
    const cdp = await ctx.newCDPSession(c), pt = (x) => [{ x, y: 150 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(380) });
    for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(380 - 22 * k) }); await c.waitForTimeout(25); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.waitForTimeout(1200);
    const swiped = await at();
    await c.touchscreen.tap(380, 150); await c.waitForTimeout(1200);
    const tapped = await at(); await ctx.close();
    return { first, swiped, tapped };
  };
  const on = await run(false), off = await run(true);
  if (process.env.DBG) console.log(JSON.stringify({ on, off }));
  assert.equal(on.swiped, (on.first + 1) % 5, 'a swipe that starts on the arrow moves on one slide: ' + JSON.stringify(on));
  assert.equal(on.tapped, (on.swiped + 1) % 5, 'a tap on the arrow still steps once');
  assert.equal(off.swiped, off.first, 'with the rule off the swipe is ignored');
  // A slideshow on a Squarespace phone page that moves on a swipe without keeping it from the browser: the recorder
  // swipes on and back again, the browser took the second for "go back", and the page went to nothing (a ticket seller's cards missing from a phone copy, 2026-12-29).
  const plain = html.replace(/w-slider-arrow-(left|right)/g, 'x-$1').replace(/w-slider-mask|w-slider|w-slide/g, (m) => ({ 'w-slider': 'sqs-gallery-block-slideshow', 'w-slide': 'slide', 'w-slider-mask': 'mask' })[m]).replace(/x-left/g, 'previous').replace(/x-right/g, 'next').replace(/sl\.forEach\(function \(e\) \{[^}]*\}\)/, "sl.forEach(function (e, n) { e.style.display = n === i ? 'inline-block' : 'none'; })")
    .replace('})();</script>', "var sx; document.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true }); document.addEventListener('touchmove', function (e) { if (sx !== null && sx - e.touches[0].clientX > 60) { sx = null; go(i + 1); } }, { passive: true }); })();</script>");
  const { PROFILES } = await import('./lib.mjs');
  const stays = async (off) => {
    delete process.env.PRESERVE_PLATFORM; if (off) process.env.PRESERVE_OFF = 'swipeKeepsPage'; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.mobile.context }); await ctx.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: plain }));
    const q = await ctx.newPage(), held = []; await q.exposeFunction('__held', (v) => { held.push(v); });
    await q.addInitScript(() => addEventListener('touchmove', () => __held(getComputedStyle(document.documentElement).overscrollBehaviorX), { passive: true, capture: true })); await q.goto('https://a.test/'); await q.waitForTimeout(300);
    const got = await recordGalleries(q, { maxMs: 60000 }).catch((e) => String(e)); const u = q.url(); if (process.env.DBG) console.log(off, u, held, JSON.stringify(got).slice(0, 400)); await ctx.close(); return { u, held: [...new Set(held)].join() };
  };
  // Whether the browser really goes back on such a swipe is up to it (it did here, and did not on the test machine), so
  // the rule is read at each swipe: while we swipe, the page tells the browser to keep its own sideways gesture out.
  const kept = await stays(false), left = await stays(true);
  assert.equal(kept.u, 'https://a.test/', 'the page is still there after the swipes');
  assert.equal(kept.held, 'none', 'the browser is kept from going back while we swipe');
  assert.equal(left.held.split(',')[0], 'auto', 'without the rule it is free to');
  // A press on the picture itself turns Squarespace's gallery block; the recorder presses it, and the copy answers the
  // same way (capture.mjs pressTests, PRESERVE_OFF=galleryPress; the cause list, 2027-01-01).
  delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
  const { LISTEN_INIT } = await import('./interact.mjs');
  const pressed = async ({ body = 'go(i + 1)', every = 0, link = false, off = false }) => {
    if (off) process.env.PRESERVE_OFF = 'galleryPress'; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ viewport: { width: 800, height: 500 } });
    const src = `<!doctype html><body style="margin:0"><style>.slide{position:absolute;inset:0;transition:opacity .3s}</style><div class="sqs-gallery-block-slideshow" style="position:relative;width:600px;height:400px">
${[0, 1, 2, 3].map((j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="opacity:${j ? 0 : 1};pointer-events:${j ? 'none' : 'auto'};background:hsl(${j * 80},60%,60%)">${link ? '<a href="#x" style="display:block;height:100%">x</a>' : ''}</div>`).join('')}</div>
<button class="next" aria-label="next">next</button><script id="site">(function () { var s = [].slice.call(document.querySelectorAll('.slide')), i = 0, g = s[0].parentElement;
var go = function (k) { i = (k + 4) % 4; s.forEach(function (e, n) { e.style.opacity = n === i ? 1 : 0; e.style.pointerEvents = n === i ? 'auto' : 'none'; e.classList.toggle('sqs-active-slide', n === i); }); };
${every ? `setInterval(function () { go(i + 1); }, ${every});` : "document.querySelector('.next').addEventListener('click', function () { go(i + 1); });"}
${body ? `g.addEventListener('click', function (e) { ${body}; });` : ''} })();</script></body>`;
    await ctx.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: src }));
    const q = await ctx.newPage(); await q.addInitScript(LISTEN_INIT); await q.goto('https://a.test/'); await q.waitForTimeout(300);
    await recordGalleries(q, { maxMs: 60000 });
    const cfg = JSON.parse(await q.evaluate(() => document.querySelector('[data-pv-gal]')?.getAttribute('data-pv-gal') || '{}')); let got = null;
    if (!every) {
      const copy = (await q.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>'), c = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage();
      await c.setContent(copy); await c.waitForTimeout(300);
      const at = () => c.evaluate(() => [...document.querySelectorAll('.slide')].findIndex((e) => getComputedStyle(e).opacity > 0.5));
      got = [await at()]; for (const x of [450, 450, 100]) { await c.mouse.click(x, 200); await c.waitForTimeout(900); got.push(await at()); }
      await c.context().close();
    }
    await ctx.close(); if (process.env.DBG) console.log(JSON.stringify({ body, every, link, off, press: cfg.press, auto: cfg.auto, got })); return { press: cfg.press, auto: cfg.auto, got: got && got.join() };
  };
  const on1 = await pressed({}); assert.equal(on1.press, 1); assert.equal(on1.got, '0,1,2,3', 'a press anywhere goes on, as live');
  const half = await pressed({ body: 'go(i + (e.clientX < 300 ? -1 : 1))' }); assert.equal(half.press, 2); assert.equal(half.got, '0,1,2,1', 'the left half goes back, as live');
  const none = await pressed({ body: '' }); assert.ok(!none.press); assert.equal(none.got, '0,0,0,0', 'one that knows no press stays');
  assert.ok(!(await pressed({ link: true })).press, 'one whose pictures are links is not pressed');
  const self = await pressed({ every: 3500 }); assert.ok(self.auto > 3000); assert.equal(self.press, 1, 'one that plays by itself too');
  assert.ok(!(await pressed({ every: 3500, body: '' })).press, 'its own turn is not taken for an answer');
  assert.equal((await pressed({ off: true })).got, '0,0,0,0', 'with the rule off the copy does nothing');
  // A tap that a link takes after all (a finger's tap goes to a link near it) leads nowhere while we press: a site that
  // changes pages in place had its other page saved as the phone copy (2027-01-02). PRESERVE_OFF=pressHoldsLinks
  const taken = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'pressHoldsLinks'; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.mobile.context });
    const src = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><style>.slide{position:absolute;inset:0}</style><div class="sqs-gallery-block-slideshow" style="position:relative;width:360px;height:400px">
${[0, 1, 2, 3].map((j) => `<div class="slide${j ? '' : ' sqs-active-slide'}" style="opacity:${j ? 0 : 1};background:hsl(${j * 80},60%,60%)"></div>`).join('')}<a href="/other" style="position:absolute;inset:0;pointer-events:none">More</a></div>
<button class="next" aria-label="next">next</button><script id="site">(function () { var s = [].slice.call(document.querySelectorAll('.slide')), i = 0, a = document.querySelector('a');
document.querySelector('.next').addEventListener('click', function () { i = (i + 1) % 4; s.forEach(function (e, n) { e.style.opacity = n === i ? 1 : 0; e.classList.toggle('sqs-active-slide', n === i); }); });
s[0].parentElement.addEventListener('click', function () {});
addEventListener('touchstart', function () { a.style.pointerEvents = 'auto'; }, true); addEventListener('touchend', function () { setTimeout(function () { a.style.pointerEvents = 'none'; }, 500); }, true);
document.addEventListener('click', function (e) { if (e.target === a) { e.preventDefault(); history.pushState(null, '', '/other'); } }); })();</script></body>`;
    await ctx.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: src }));
    const q = await ctx.newPage(); await q.addInitScript(LISTEN_INIT); await q.goto('https://a.test/' + (off ? 'off' : 'on')); await q.waitForTimeout(300);
    const out = await recordGalleries(q, { maxMs: 60000 }), u = new URL(q.url()).pathname; await ctx.close();
    if (process.env.DBG) console.log(off, u, JSON.stringify(out).slice(0, 300)); return { u, press: out?.[0]?.press };
  };
  const heldOn = await taken(false); assert.equal(heldOn.u, '/on', 'a link that takes the tap leads nowhere'); assert.ok(!heldOn.press);
  assert.equal((await taken(true)).u, '/other', 'without the rule the page goes elsewhere');
  console.log('ok test-gallery-swipe-from-arrow');
} finally { await b.close(); }
