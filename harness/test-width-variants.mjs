// A site that keeps only the version of a part for the open width (Framer: each breakpoint's variant is drawn by
// script, and its hidden-* media rules are dropped once the page is running). Captured at 1440, the copy showed the
// 1440 header and hero at 1024 too (custom-built sites, round 1, 2026-12-22: Billow, Amby, Sully). The width step
// keeps each other width's version beside it, marked with the widths it shows at; build turns the marks into rules.
// Usage: node test-width-variants.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { widthVariants } from './capture.mjs';
import { wbandCss } from './build.mjs';
const site = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}
.bar{height:60px}.wide a,.narrow a{display:block;height:40px}.wrap{display:contents}</style></head><body>
<main><header class="bar"></header><section class="hero"><p>Hello there</p></section><section class="film"></section><footer><p>Same at every width</p></footer></main>
<script>
function draw(){
  var w = innerWidth, h = document.querySelector('header'), s = document.querySelector('.hero');
  h.innerHTML = w >= 1200 ? '<nav class="wide"><a>Work</a><a>About</a></nav>' : '<nav class="narrow"><a>Menu</a></nav>';
  // A wrapper drawn as only its children, as Framer's per-width wrappers are.
  s.innerHTML = '<div class="wrap ' + (w >= 1200 ? 'big' : 'small') + '"><h1>' + (w >= 1200 ? 'Big hello' : 'Small hello') + '</h1></div>';
  // A silent film the site's code starts (no autoplay written in the page), in each width's version.
  var f = document.querySelector('.film'); f.innerHTML = '<div class="' + (w >= 1200 ? 'fw' : 'fn') + '" style="height:50px"><video loop style="height:40px"></video></div>';
  var v = f.querySelector('video'); v.muted = true; v.autoplay = true;
}
draw(); addEventListener('resize', draw);
</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(site);
  const n = await widthVariants(p, 'desktop');
  assert.ok(n >= 2, `kept the narrow header and hero: ${n}`);
  const got = await p.evaluate(() => [...document.querySelectorAll('[data-pv-wband]')].map((e) => [e.className, e.getAttribute('data-pv-wband')]));
  const band = (c) => (got.find(([k]) => k === c) || [])[1];
  assert.equal(band('narrow'), '0,1200', `narrow header for under 1200: ${JSON.stringify(got)}`);
  assert.equal(band('wide'), '1200,', `wide header from 1200 up: ${JSON.stringify(got)}`);
  assert.equal(band('wrap small'), '0,1200', `narrow hero, though its wrapper has no box: ${JSON.stringify(got)}`);
  assert.ok(!got.some(([c]) => c === '' || /footer/.test(c)), 'nothing the same at every width is marked');
  assert.equal(band('fn'), '0,1200', `narrow film part kept: ${JSON.stringify(got)}`);
  assert.ok(await p.evaluate(() => { const v = document.querySelector('.fn video'); return ['autoplay', 'muted', 'playsinline', 'loop'].every((a) => v.hasAttribute(a)); }), 'the other width\'s silent film plays by itself in the copy');
  // The live tab too, which the check's reference shots are taken from: only this width's versions show.
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('nav, h1')].filter((e) => e.getClientRects().length).map((e) => e.textContent).join(' | ')), 'WorkAbout | Big hello', 'live tab at 1440 shows only its own versions');
  // As the copy will be: the site's script gone, the marks turned into rules.
  const html = await p.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  const bands = [...new Set(got.map(([, v]) => v))];
  await p.setContent('<!doctype html>' + html.replace('</head>', `<style>${wbandCss(bands)}</style></head>`));
  const shown = (w) => p.setViewportSize({ width: w, height: 900 }).then(() => p.evaluate(() => [...document.querySelectorAll('nav, h1')].filter((e) => e.getClientRects().length).map((e) => e.textContent).join(' | ')));
  assert.equal(await shown(1440), 'WorkAbout | Big hello', 'at 1440 as captured');
  assert.equal(await shown(1024), 'Menu | Small hello', 'at 1024 the narrow versions');
  assert.equal(await shown(1300), 'WorkAbout | Big hello', 'at 1300 the wide ones');
  console.log('width variants: ok');
} finally { await b.close(); }
