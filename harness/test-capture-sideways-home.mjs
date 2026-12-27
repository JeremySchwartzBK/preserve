// A page box that was moved sideways by one of our steps is put back. Kidznbaby's phone page sits in a box as wide as
// the window that cuts off what sticks out sideways. The step that tries films under the pointer brought a film in a
// row to the middle of the window, which moved that box 39 px. The store pins its top bar by watching a small marker
// at the page's top left; the marker was then outside the window at every depth, the bar stayed pinned, the recorder
// of what the bar does on scroll saw no change, and the copy's bar scrolled away with the page.
// (Shopify round 5, 2026-12-26).
// Usage: node test-capture-sideways-home.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { hoverVideos, sidewaysHome } = await import('./capture.mjs');

const html = `<!doctype html><body style="margin:0"><div id="root" style="width:100%;overflow-x:hidden">
<div id="marker" style="width:10px;height:10px"></div><div style="height:900px"></div>
<div style="display:flex;width:900px"><div style="flex:0 0 330px;height:300px;background:#ccd"></div>
<video muted playsinline style="flex:0 0 300px;width:300px;height:300px;background:#334"></video><div style="flex:0 0 270px;height:300px;background:#dcc"></div></div>
<div style="height:1500px"></div></div></body>`;

const b = await launch();
try {
  const run = async (off) => {
    process.env.PRESERVE_OFF = off;
    const page = await b.newPage({ viewport: { width: 390, height: 760 } });
    await page.setContent(html); await page.waitForTimeout(200);
    await hoverVideos(page);
    const r = await page.evaluate(() => [document.getElementById('root').scrollLeft, Math.round(document.getElementById('marker').getBoundingClientRect().left)]);
    await page.evaluate(() => { document.getElementById('root').scrollLeft = 25; });
    const n = await sidewaysHome(page);
    const after = await page.evaluate(() => document.getElementById('root').scrollLeft);
    await page.close();
    return { r, n, after };
  };
  const on = await run('');
  assert.deepEqual(on.r, [0, 0], 'after the films step the page box stands where it was: ' + JSON.stringify(on));
  assert.equal(on.after, 0, 'and a box moved by any step is put back: ' + JSON.stringify(on));
  const off = await run('sidewaysHome');
  assert.ok(off.r[0] > 10 && off.r[1] < -10, 'with the rule off the films step leaves the page moved sideways: ' + JSON.stringify(off));
  assert.equal(off.after, 25);
  console.log('sideways home: ok');
} finally { await b.close(); }
