// A header its site's code folds into a menu button when the links no longer fit (capture.mjs widthStates, build.mjs
// WIDTH_STATES_SCRIPT): Reverie Hats marks its header "fit-nav" and hides the links below some window width that no
// media rule names; the copy kept the wide header and its links ran off the window's edge at 1024. The switch is
// read off the live page with its width, and the copy plays it without the site's code. A part that changes for
// good, and one inside a carousel, are left alone.
// Usage: node test-width-states.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { widthStates } = await import('./capture.mjs');
const build = await import('./build.mjs');

const PAGE = `<!doctype html><html><head><style>body{margin:0}header{display:flex;white-space:nowrap}.logo{width:200px}.links a{display:inline-block;width:160px}.burger{display:none}
header[fit-nav] .burger{display:block}header.is-narrow{background:#eee}[hidden]{display:none}</style></head><body>
<header class="site-header wide"><div class="logo">Logo</div><div class="links" data-desktop-nav><a>One</a><a>Two</a><a>Three</a><a>Four</a><a>Five</a><a>Six</a></div><button class="burger">Menu</button><span id="once">x</span></header>
<main style="height:2000px">page</main>
<script>var h=document.querySelector('header'),l=h.querySelector('.links');function fit(){var no=innerWidth<200+6*160+40;h.toggleAttribute('fit-nav',no);h.classList.toggle('is-narrow',no);h.classList.toggle('wide',!no);l.toggleAttribute('hidden',no);if(no)document.getElementById('once').setAttribute('data-seen','1')}fit();addEventListener('resize',fit)</script></body></html>`;
const b = await launch();
try {
  const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.setContent(PAGE);
  assert.equal(await widthStates(page), 2, 'the header and its links are marked');
  assert.deepEqual(page.viewportSize(), { width: 1440, height: 900 }, 'the window is back as it was');
  const ws = await page.evaluate(() => JSON.parse(document.querySelector('header').getAttribute('data-pv-ws')));
  assert.equal(ws.length, 1); assert.ok(Math.abs(ws[0][0] - 1199) <= 2, `the switch is at the width the site makes it (${ws[0][0]})`);
  assert.deepEqual(ws[0][1].map((o) => o.join(':')).sort(), ['+:is-narrow', '-:wide', 'fit-nav:'], 'what the header takes on');
  assert.equal(await page.evaluate(() => document.getElementById('once').getAttribute('data-pv-ws')), null, 'a part that is not put back is left alone');
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-wsc]').length), 0, 'no working marks left');
  // The copy: the site's code gone, ours runs.
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((e) => e.remove()); return document.documentElement.outerHTML; });
  const script = build.WIDTH_STATES_SCRIPT;
  assert.ok(script, 'the build exports the script');
  const copy = await (await b.newContext({ viewport: { width: 1024, height: 900 } })).newPage();
  await copy.setContent('<!doctype html>' + html.replace('</body>', script + '</body>'));
  const st = () => copy.evaluate(() => { const h = document.querySelector('header'); return [h.hasAttribute('fit-nav'), h.className, getComputedStyle(h.querySelector('.links')).display, getComputedStyle(h.querySelector('.burger')).display, document.documentElement.scrollWidth <= innerWidth].join(' '); });
  assert.equal(await st(), 'true site-header is-narrow none block true', 'opened narrow: links folded into the button, nothing past the edge');
  await copy.setViewportSize({ width: 1440, height: 900 }); await copy.waitForTimeout(100);
  assert.equal(await st(), 'false site-header wide inline-block none true'.replace('inline-block', 'block'), 'widened: the links are back');
  await copy.setViewportSize({ width: 1100, height: 900 }); await copy.waitForTimeout(100);
  assert.equal((await st()).split(' ')[0], 'true', 'narrowed again: folded again');
  console.log('width states: ok');
} finally { await b.close(); }
