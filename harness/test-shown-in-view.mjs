// Parts a site keeps unpainted until they scroll into view (content-visibility: hidden, switched by its own code) are
// marked at capture with how they painted in view, and the copy paints them that way with the site's code gone: the
// card that was in view, and the other slides beside it; a part that stays unpainted in view is left alone
// (Cranks & Coffee's product cards on Horizon, Shopify round 2). Usage: node test-shown-in-view.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { markShownInView } = await import('./capture.mjs');
const { CV_CSS } = await import('./build.mjs');

const BODY = `<style>body{margin:0}.slide{width:200px;height:200px}.slide:not([aria-hidden="false"]){content-visibility:hidden}.slide[aria-hidden="false"]+.slide{content-visibility:auto}
#closed{content-visibility:hidden;height:50px}</style>
<div style="height:1500px">top</div>
<div id="row" style="display:flex"><div class="slide" id="s1" aria-hidden="true">one</div><div class="slide" id="s2" aria-hidden="true">two</div><div class="slide" id="s3" aria-hidden="true">three</div></div>
<div id="closed">closed until found</div>
<div style="height:1500px">end</div>`;
const SITE = `<script>new IntersectionObserver(function(es){es.forEach(function(e){document.getElementById('s1').setAttribute('aria-hidden',e.isIntersecting?'false':'true')})}).observe(document.getElementById('row'))</script>`;
const b = await launch();
try {
  const page = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  await page.setContent(`<!doctype html><body>${BODY}${SITE}</body>`);
  assert.equal(await markShownInView(page), 3, 'the three slides are marked');
  const marks = await page.evaluate(() => ['s1', 's2', 's3', 'closed'].map((i) => document.getElementById(i).getAttribute('data-pv-cv')));
  assert.deepEqual(marks, ['visible', 'auto', 'auto', null], 'as painted in view; the slides beside it left to the browser; a part unpainted in view left alone');
  assert.equal(await page.evaluate(() => scrollY), 0, 'the page is back at the top');
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-cv0]').length), 0, 'no working marks are left');
  // The copy: the same page as saved at the top, without the site's code, with our rule.
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.body.innerHTML; });
  const copy = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  await copy.setContent(`<!doctype html><head>${CV_CSS}</head><body>${html}</body>`);
  const cv = await copy.evaluate(() => ['s1', 's2', 's3', 'closed'].map((i) => getComputedStyle(document.getElementById(i)).contentVisibility));
  assert.deepEqual(cv, ['visible', 'auto', 'auto', 'hidden']);
  // A page with nothing of the kind is not scrolled at all.
  const plain = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  await plain.setContent('<!doctype html><body><div style="height:3000px">x</div><script>window.moved=0;addEventListener("scroll",function(){window.moved++})</script></body>');
  assert.equal(await markShownInView(plain), 0); assert.equal(await plain.evaluate(() => window.moved), 0);
  console.log('shown in view: ok');
} finally { await b.close(); }
process.exit(0);
