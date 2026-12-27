// A slideshow whose row the site places in px is saved with that place at the capture width. Opened in a narrower
// window, the copy draws it for that width at once: until its first move or a resize the row stood where the wider
// window had it (a slideshow saved on a later step than its first), cards cut off at the side, and the copy opened narrow differed from the copy resized to narrow
// (Hubcycle's phone carousels, saved 326 px wide, opened on a 360 px phone: 120 px to the left; Webflow held-back
// sites, 2026-12-25). window.__pvNoFitOpen switches it off. Usage: node test-gallery-fit-at-open.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch } = await import('./lib.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

// Saved 400 px wide, resting on its second step: slides fill the slideshow, the row stands three slides along.
const N = 4, row = (i) => `transform: translateX(${-400 * (i + 2)}px);`;
const steps = [...Array(3)].map((_, i) => [['row', row(i), 'data-s=' + i, 0], ...[...Array(N + 2)].map(() => ['slide', '', '', 0])]);
const cfg = JSON.stringify({ id: 0, auto: 3000, w: 400, steps }).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const saved = `<!doctype html><body style="margin:0"><style>.gal{width:100%;overflow:hidden}.row{display:flex}.slide{flex:0 0 100%;height:120px;background:#369}</style>
<div class="gal" data-pv-gal="${cfg}"><div class="row" data-pv-gi="0" data-s="1" style="${row(1)}">${[...Array(N + 2)].map((_, j) => `<div class="slide" data-pv-gi="${j + 1}">${j}</div>`).join('')}</div></div></body>`;

const b = await launch();
try {
  const run = async (width, off, resizeTo) => {
    const c = await b.newPage({ viewport: { width, height: 500 } });
    await c.addInitScript(() => { window.__pvStill = true; });
    await c.setContent(saved.replace('</body>', (off ? '<script>window.__pvNoFitOpen=true</script>' : '') + GALLERY_SCRIPT + '</body>')); await c.waitForTimeout(300);
    if (resizeTo) { await c.setViewportSize({ width: resizeTo, height: 500 }); await c.waitForTimeout(400); }
    const xs = await c.evaluate(() => [...document.querySelectorAll('.slide')].map((e) => Math.round(e.getBoundingClientRect().left)));
    await c.close(); return xs;
  };
  const same = await run(400), narrow = await run(300), old = await run(300, true), resized = await run(400, false, 300);
  if (process.env.DBG) console.log(JSON.stringify({ same, narrow, old, resized }));
  assert.equal(same[3], 0, 'at the saved width the fourth slide shows, as saved: ' + same);
  assert.equal(narrow[3], 0, 'opened narrower, the same slide fills the window: ' + narrow);
  assert.deepEqual(narrow, resized, 'opened narrow is the same as resized to narrow');
  assert.notEqual(old[3], 0, 'with the rule off the row stands where the wider window had it: ' + old);
  console.log('ok test-gallery-fit-at-open');
} finally { await b.close(); }
