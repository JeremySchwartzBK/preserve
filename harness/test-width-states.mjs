// A header its site's code folds into a menu button when the links no longer fit (capture.mjs widthSizes, build.mjs
// WIDTH_SIZES_SCRIPT): Reverie Hats marks its header with an attribute of its own ("fit-nav") and hides the links
// below some window width that no media rule names; the copy kept the wide header and its links ran off the window's
// edge at 1024. Attributes the site's script puts on and takes off with the window's width are tabled like class
// names, and the copy plays them without the site's code. One that is not put back is left alone.
// Usage: node test-width-states.mjs
import assert from 'node:assert/strict';
const { launch } = await import('./lib.mjs');
const { widthSizes } = await import('./capture.mjs');
const { WIDTH_SIZES_SCRIPT } = await import('./build.mjs');

const PAGE = `<!doctype html><html><head><style>body{margin:0}header{display:flex;white-space:nowrap}.logo{width:200px}.links a{display:inline-block;width:160px}.burger{display:none}
header[fit-nav] .burger{display:block}[hidden]{display:none}</style></head><body>
<header class="site-header"><div class="logo">Logo</div><div class="links" data-desktop-nav><a>One</a><a>Two</a><a>Three</a><a>Four</a><a>Five</a><a>Six</a></div><button class="burger">Menu</button><span id="once">x</span></header>
<main style="height:2000px">page</main>
<script>var h=document.querySelector('header'),l=h.querySelector('.links');function fit(){var no=innerWidth<200+6*160+40;h.toggleAttribute('fit-nav',no);h.setAttribute('data-room',no?'tight':'wide');l.toggleAttribute('hidden',no);if(no)document.getElementById('once').setAttribute('data-seen','1')}fit();addEventListener('resize',fit)</script></body></html>`;
const b = await launch();
try {
  const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.setContent(PAGE);
  const r = await widthSizes(page, 'desktop');
  assert.equal(r.parts, 2, 'the header and its links are marked');
  assert.deepEqual(page.viewportSize(), { width: 1440, height: 900 }, 'the window is back as it was');
  const T = await page.evaluate(() => JSON.parse(document.querySelector('header').getAttribute('data-pv-ws')));
  assert.deepEqual(Object.keys(T).sort(), ['?data-room', '?fit-nav', '~']);
  const sw = T['?fit-nav'].filter((x) => x[2])[0];
  assert.ok(sw && sw[1] === '1' && 1200 - sw[0] <= 40 && sw[0] < 1200, `the switch is close under the width the site makes it (${JSON.stringify(T['?fit-nav'])})`);
  assert.equal(await page.evaluate(() => document.getElementById('once').getAttribute('data-pv-ws')), null, 'a part that is not put back is left alone');
  // The copy: the site's code gone, ours runs.
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((e) => e.remove()); return document.documentElement.outerHTML; });
  const copy = await (await b.newContext({ viewport: { width: 1024, height: 900 } })).newPage();
  await copy.setContent('<!doctype html>' + html.replace('</body>', WIDTH_SIZES_SCRIPT + '</body>'));
  const st = () => copy.evaluate(() => { const h = document.querySelector('header'); return [h.hasAttribute('fit-nav'), h.getAttribute('data-room'), getComputedStyle(h.querySelector('.links')).display, getComputedStyle(h.querySelector('.burger')).display, document.documentElement.scrollWidth <= innerWidth, h.hasAttribute('data-pv-wfit')].join(' '); });
  assert.equal(await st(), 'true tight none block true true', 'opened narrow: links folded into the button, nothing past the edge');
  await copy.setViewportSize({ width: 1440, height: 900 }); await copy.waitForTimeout(150);
  assert.equal(await st(), 'false wide block none true true', 'widened: the links are back');
  await copy.setViewportSize({ width: 1100, height: 900 }); await copy.waitForTimeout(150);
  assert.equal((await st()).split(' ')[0], 'true', 'narrowed again: folded again');
  console.log('width states: ok');
} finally { await b.close(); }
