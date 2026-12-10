// A header whose look switches by a data attribute once the page scrolls (Horizon's header-component goes from
// data-sticky-state="inactive" to "active" and its solid background hangs off that; in the copy the header stayed
// see-through all the way down: measuring K14, Shopify round 2). Read off the page like a class, not on Squarespace.
// An attribute that only says which way the page last moved is not a depth and is left alone, and the page is saved
// with the value it has at the top. Usage: node test-header-scroll-attr.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { headerScroll } = await import('./capture.mjs');
const { HEADER_SCROLL_SCRIPT } = await import('./build.mjs');
const page = (code, extra = '') => `<!doctype html><html><head><style>body{margin:0;height:4000px}header{position:fixed;top:0;left:0;right:0;height:80px}header-component{display:block;height:80px;background:transparent}header-component[data-sticky-state="active"]{background:rgb(0, 0, 0)}</style></head><body>
<header class="shopify-section"><header-component class="header" data-sticky-state="inactive" data-scroll-direction="none"${extra}><a>logo</a></header-component></header>${code}</body></html>`;
const site = `<script>var last=0;addEventListener('scroll',function(){var h=document.querySelector('header-component');h.setAttribute('data-sticky-state',scrollY>40?'active':'inactive');h.setAttribute('data-scroll-direction',scrollY>last?'down':'up');last=scrollY})</script>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 390, height: 800 } });
  await p.setContent(page(site));
  const r = await headerScroll(p);
  assert.deepEqual(r.marks, ['@data-sticky-state=active@41'], `found the attribute and its depth, not the direction: ${r.marks}`);
  assert.equal(await p.getAttribute('header-component', 'data-pv-hscroll'), '[["@data-sticky-state=active",41]]');
  // The copy: the site's code gone, our stand-in in its place.
  await p.setContent(page('', ` data-pv-hscroll='[["@data-sticky-state=active",41]]'`) + HEADER_SCROLL_SCRIPT);
  const look = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(80); return p.evaluate(() => [document.querySelector('header-component').getAttribute('data-sticky-state'), getComputedStyle(document.querySelector('header-component')).backgroundColor]); };
  assert.deepEqual(await look(0), ['inactive', 'rgba(0, 0, 0, 0)'], 'top of the page: as it arrived');
  assert.deepEqual(await look(600), ['active', 'rgb(0, 0, 0)'], 'scrolled: the solid bar');
  assert.deepEqual(await look(10), ['inactive', 'rgba(0, 0, 0, 0)'], 'back at the top: see-through again');
  console.log('header scroll attr: ok');
} finally { await b.close(); }
