// A header whose look switches by a class name once the page scrolls (capture.mjs headerScroll, build.mjs
// HEADER_SCROLL_SCRIPT, gap row 138): Jon Keen's head code adds "scrollNav" past 100 px and the header turns navy and
// shows its links; the copy drops that code, so its header kept the top-of-page look. The depth is read off the page,
// never the code, and a class that just changes over time is not taken for one.
// Usage: node test-header-scroll-class.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { headerScroll, headerFreshDepth } from './capture.mjs';
import { HEADER_SCROLL_SCRIPT } from './build.mjs';
const page = (code) => `<!doctype html><html><head><style>body{margin:0;height:4000px}header{position:fixed;top:0;left:0;right:0;height:80px}.scrollNav{background:navy}nav{display:none}.scrollNav nav{display:block}</style></head><body>
<header class="header"><a class="logo">JK</a><nav><a>Work</a></nav><span class="tick">.</span></header>${code}</body></html>`;
const site = `<script>addEventListener('scroll',function(){document.querySelector('.header').classList.toggle('scrollNav',scrollY>100)});var n=0;setInterval(function(){document.querySelector('.tick').classList.toggle('on',++n%2)},90)</script>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(page(site));
  const r = await headerScroll(p);
  assert.deepEqual(r.marks, ['scrollNav@101'], `found the class and its depth: ${r.marks}`);
  const mark = await p.evaluate(() => [...document.querySelectorAll('[data-pv-hscroll]')].map((e) => e.tagName + ' ' + e.getAttribute('data-pv-hscroll')));
  assert.deepEqual(mark, ['HEADER [["scrollNav",101]]']);
  // The copy: the site's code gone, our stand-in in its place.
  await p.setContent(page('').replace('<header class="header"', `<header class="header" data-pv-hscroll='[["scrollNav",101]]'`) + HEADER_SCROLL_SCRIPT);
  const look = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(80); return p.evaluate(() => [document.querySelector('header').classList.contains('scrollNav'), getComputedStyle(document.querySelector('nav')).display]); };
  assert.deepEqual(await look(0), [false, 'none'], 'top of the page: as it arrived');
  assert.deepEqual(await look(300), [true, 'block'], 'scrolled: the scrolled look, links shown');
  assert.deepEqual(await look(50), [false, 'none'], 'back near the top: off again');
  // A theme that works its depth out again after a resize (Ivankyo, 2026-12-30): the copy gets the depth a visitor's page has;
  // one that is as deep on a fresh page is left alone.
  process.env.PRESERVE_PLATFORM = 'shopify';
  for (const [again, want] of [[1100, 312], [300, 300]]) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), q = await ctx.newPage();
    await ctx.route('https://site.test/**', (x) => x.fulfill({ contentType: 'text/html', body: page(`<script>var d=300;addEventListener('resize',function(){d=${again}});addEventListener('scroll',function(){document.querySelector('.header').classList.toggle('scrollNav',scrollY>d)})</script>`) }));
    await q.goto('https://site.test/'); await q.setViewportSize({ width: 1440, height: 901 }); await q.waitForTimeout(200); await q.setViewportSize({ width: 1440, height: 900 }); await q.waitForTimeout(200);
    const deep = (await headerScroll(q)).marks[0]; assert.ok(Math.abs(+deep.split('@')[1] - again) < 4, deep);
    await headerFreshDepth(q); const y = await q.evaluate(() => JSON.parse(document.querySelector('[data-pv-hscroll]').getAttribute('data-pv-hscroll'))[0][1]);
    assert.ok(Math.abs(y - want) <= 14, `${again}: ${y}`); assert.equal(q.context().pages().length, 1, 'the fresh page is shut again'); await ctx.close();
  }
  console.log('header scroll class: ok');
} finally { await b.close(); }
