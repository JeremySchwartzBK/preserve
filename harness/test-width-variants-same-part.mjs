// A part whose own class name follows the window (a reviews row its code names "large" or "medium" by its width) is
// one part, not one per width: the very element stays on the page. Taken for a part of other widths, Girlfriend's
// Okendo reviews carousel was saved twice, and the one for wide windows stood in its narrowest state, one card across
// where the live store shows four (Shopify, 2026-12-23). A part the site draws anew per width is still kept per width.
// Usage: node test-width-variants-same-part.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { widthVariants } from './capture.mjs';
const site = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0}
.row,.bar{height:80px}.row p,.bar a{display:block;height:40px}</style></head><body>
<main><header class="bar"></header><section><div class="row is-large"><p>Four cards</p></div></section><footer><p>Same at every width</p></footer></main>
<script>
function draw(){
  var w = innerWidth, r = document.querySelector('.row'), h = document.querySelector('header');
  r.className = 'row ' + (w >= 1200 ? 'is-large' : 'is-medium');
  h.innerHTML = w >= 1200 ? '<nav class="wide"><a>Work</a></nav>' : '<nav class="narrow"><a>Menu</a></nav>';
}
draw(); addEventListener('resize', draw);
</script></body></html>`;
const b = await launch();
try {
  for (const off of [false, true]) {
    if (off) process.env.PRESERVE_OFF = 'variantSameElement'; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(site);
    await widthVariants(p, 'desktop');
    const got = await p.evaluate(() => ({ rows: document.querySelectorAll('.row').length, marked: document.querySelectorAll('.row[data-pv-wband]').length, navs: document.querySelectorAll('nav[data-pv-wband]').length, cls: document.querySelector('.row').className }));
    if (off) assert.ok(got.rows === 2 && got.marked === 2, `without the rule the row is kept twice: ${JSON.stringify(got)}`);
    else {
      assert.equal(got.rows, 1, `the row is one part: ${JSON.stringify(got)}`);
      assert.equal(got.marked, 0, 'and carries no range of widths');
      assert.equal(got.navs, 2, 'the header menu drawn anew per width is still kept per width');
    }
    await p.close();
  }
  // A slideshow that sizes itself a step behind the window is left at the size it had before the tour (Grundig's, 2026-12-27).
  process.env.PRESERVE_PLATFORM = 'shopify';
  for (const off of [false, true]) {
    if (off) process.env.PRESERVE_OFF = 'variantsPutBack'; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(`<!doctype html><style>body{margin:0}</style><main><div id="v" style="height:576px"><p>Slide</p></div></main><script>var w=innerWidth;addEventListener('resize',function(){document.getElementById('v').style.height=w*0.4+'px';w=innerWidth})</script>`);
    await widthVariants(p, 'desktop');
    const h = await p.evaluate(() => document.getElementById('v').style.height);
    assert.equal(h, off ? '768px' : '576px', off ? 'without the rule it keeps the size of the last width visited' : 'its height is put back');
    await p.close();
  }
  console.log('ok');
} finally { delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM; await b.close(); }
