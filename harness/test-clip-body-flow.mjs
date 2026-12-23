// A store theme sets the page's scrolling on <body> (overflow-x hidden, overflow-y scroll) and nothing on the root,
// so the browser hands it to the window and the sticky top bar holds. The phone copy's sideways clip on the root
// ended that: the body became a scrolling box that never scrolls and the bar left with the page (Little Big Bikes,
// Primitive Skate, Aruwant; Shopify stores, 2026-12-23). The capture marks such a page and the clip is then written
// on <body> alone. Usage: node test-clip-body-flow.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { noteBodyFlow } = await import('./capture.mjs');
const { CLIP_CSS } = await import('./build.mjs');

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
  console.log('clip body flow: ok');
} finally { await browser.close(); }
