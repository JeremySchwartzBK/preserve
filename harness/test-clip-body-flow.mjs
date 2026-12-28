// A store theme sets the page's scrolling on <body> (overflow-x hidden, overflow-y scroll) and nothing on the root,
// so the browser hands it to the window and the sticky top bar holds. The phone copy's sideways clip on the root
// ended that: the body became a scrolling box that never scrolls and the bar left with the page (Little Big Bikes,
// Primitive Skate, Aruwant; Shopify stores, 2026-12-23). The capture marks such a page and the clip is then written
// on <body> alone.
// The same on every platform (2026-12-23): a Squarespace page whose custom CSS sets overflow-x:hidden and
// overflow-y:auto on the body had its scroll-driven animations frozen in the phone copy, which followed a body that
// never scrolls.
// Usage: node test-clip-body-flow.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { noteBodyFlow, marksBodyFlow } = await import('./capture.mjs');
const { CLIP_CSS, BODY_LOCK_SCRIPT } = await import('./build.mjs');

const page = (body, clip, mark) => `<!doctype html><html${mark ? ' data-pv-bodyflow=""' : ''}><head><style>body{margin:0;${body}}
header{position:sticky;top:0;height:60px;background:#fc0}main{height:3000px;background:#eee}.wide{width:520px;height:40px;background:#c00}</style>${clip}</head>
<body><header>Shop</header><main><div class="wide"></div></main></body></html>`;
const BODY = 'position:relative;overflow-x:hidden;overflow-y:scroll';

const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const at = async (html) => { await p.setContent(html); await p.evaluate(() => scrollTo(0, 900)); await sleep(150); return p.evaluate(() => [scrollY, Math.round(document.querySelector('header').getBoundingClientRect().top)]); };
  assert.deepEqual(await at(page(BODY, '', false)), [900, 0], 'the site itself: the bar holds');
  await p.setContent(page(BODY, '', false));
  assert.equal(await p.evaluate(noteBodyFlow), true, 'the capture sees the scrolling set on the body');
  assert.equal(await p.evaluate(() => document.documentElement.hasAttribute('data-pv-bodyflow')), true, 'and marks the root');
  assert.deepEqual(await at(page(BODY, CLIP_CSS, true)), [900, 0], 'the copy, marked: the bar holds');
  assert.deepEqual(await at(page(BODY, CLIP_CSS, false)), [900, -900], 'unmarked, the clip on the root sends the bar away with the page (the old behaviour)');
  await p.setContent(page('', '', false));
  assert.equal(await p.evaluate(noteBodyFlow), false, 'an ordinary page is not marked');
  await p.setContent(page('', CLIP_CSS, false));
  assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).overflowX), 'clip', 'and keeps the clip on its root');
  // A theme that holds the page still behind its open menu ("overflow: hidden" on the body, set by a class): the wheel
  // moves nothing and the bar stays, as on the site; shut again, the page scrolls and the clip is back.
  const menu = async (html) => { await p.setContent(html); await p.evaluate(() => scrollTo(0, 0)); await p.addStyleTag({ content: '.lock{overflow:hidden}' }); await p.mouse.move(200, 400); const look = () => p.evaluate(() => [scrollY, Math.round(document.querySelector('header').getBoundingClientRect().top)]), wheel = async () => { await p.mouse.wheel(0, 300); await sleep(250); return look(); };
    await wheel(); await p.evaluate(() => document.body.classList.add('lock')); await sleep(50); const open = await wheel(); await p.evaluate(() => scrollBy(0, 100)); await sleep(100); const moved = await look();
    await p.evaluate(() => document.body.classList.remove('lock')); await sleep(50); return [open, moved, await wheel(), await p.evaluate(() => getComputedStyle(document.documentElement).overflowX)]; };
  const locked = (clip, script = '') => page('', clip, false).replace('</body>', script + '</body>');
  assert.deepEqual((await menu(locked(''))).slice(0, 3), [[300, 0], [400, 0], [700, 0]], 'the site itself: held behind the menu');
  assert.deepEqual(await menu(locked(CLIP_CSS, BODY_LOCK_SCRIPT)), [[300, 0], [400, 0], [700, 0], 'clip'], 'the copy: the same');
  assert.notDeepEqual((await menu(locked(CLIP_CSS)))[1], [400, 0], 'without the script the bar leaves with the page');
  // An animation that plays with the scroll (animation-timeline: view()) follows the window on the site and in the
  // marked copy; unmarked, it follows the body, which never scrolls, and stands at one point whatever the scroll.
  const anim = (clip, mark) => `<!doctype html><html${mark ? ' data-pv-bodyflow=""' : ''}><head><style>body{margin:0;overflow-x:hidden;overflow-y:auto}
@keyframes in{from{opacity:0}to{opacity:1}}.sp{height:1200px}.b{height:200px;background:#06c;animation:in linear both;animation-timeline:view();animation-range:entry 0% entry 100%}</style>${clip}</head>
<body><div class="sp"></div><div class="b"></div><div class="sp"></div></body></html>`;
  const shown = async (html, y) => { await p.setContent(html); await p.evaluate((y) => scrollTo(0, y), y); await sleep(200); return p.evaluate(() => +getComputedStyle(document.querySelector('.b')).opacity); };
  if (await p.evaluate(() => CSS.supports('animation-timeline: view()'))) {
    assert.ok(await shown(anim('', false), 0) < 0.1 && await shown(anim('', false), 900) > 0.9, 'the site itself: unseen below the fold, faded in once scrolled to');
    assert.ok(await shown(anim(CLIP_CSS, true), 0) < 0.1 && await shown(anim(CLIP_CSS, true), 900) > 0.9, 'the copy, marked: the same');
    assert.ok(await shown(anim(CLIP_CSS, false), 0) > 0.9, 'unmarked, the animation follows a body that never scrolls and is over before the page moves (the old behaviour)');
  }
  // Which captures mark it: phone copies on every platform; the switch puts it back to other platforms only.
  assert.equal(marksBodyFlow('mobile'), true); assert.equal(marksBodyFlow('desktop'), false);
  process.env.PRESERVE_PLATFORM = 'squarespace';
  assert.equal(marksBodyFlow('mobile'), true, 'Squarespace phone copies too');
  process.env.PRESERVE_OFF = 'bodyFlowAll'; assert.equal(marksBodyFlow('mobile'), false, 'switched back: other platforms only');
  process.env.PRESERVE_PLATFORM = 'shopify'; assert.equal(marksBodyFlow('mobile'), true);
  process.env.PRESERVE_OFF = 'bodyFlow'; assert.equal(marksBodyFlow('mobile'), false, 'off altogether');
  delete process.env.PRESERVE_OFF;
  console.log('clip body flow: ok');
} finally { await browser.close(); }
