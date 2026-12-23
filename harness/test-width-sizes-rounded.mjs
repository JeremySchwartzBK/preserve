// The width-fitting script (build.mjs WIDTH_SIZES_SCRIPT) still owns a size that another script of ours wrote back
// rounded. Our scroll player writes a pinned part's width back as 1351px for the 1350.41px the site wrote; read as
// "somebody else's value", that handed the part over for good, and a copy opened wide and then narrowed kept the wide
// size on the pinned part (Acova, a never-seen Webflow site, 2026-12-23: "12% differs when resized"). A value far from
// any we have had is still somebody else's. With window.__pvWsExact the old exact test is back.
// Usage: node test-width-sizes-rounded.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { WIDTH_SIZES_SCRIPT } from './build.mjs';

const T = JSON.stringify({ '~': 1440, width: [[1024, '951.062px'], [1440, '1350.41px'], [1536, '1360px']] }).replace(/"/g, '&quot;');
const page = (exact) => `<!doctype html><body style="margin:0">${exact ? '<script>window.__pvWsExact=1</script>' : ''}
<div id="a" data-pv-ws="${T}" style="width:1350.41px;height:50px;background:#c33"></div>
<div id="b" data-pv-ws="${T}" style="width:1350.41px;height:50px;background:#36c"></div>${WIDTH_SIZES_SCRIPT}</body>`;
const browser = await launch();
try {
  for (const exact of [false, true]) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 700 } });
    await p.setContent(page(exact)); await sleep(200);
    // Another script writes a's width back rounded, and gives b a size of its own.
    await p.evaluate(() => { document.getElementById('a').style.setProperty('width', '1351px'); document.getElementById('b').style.setProperty('width', '600px'); }); await sleep(200);
    await p.setViewportSize({ width: 1024, height: 700 }); await sleep(400);
    const w = await p.evaluate(() => [document.getElementById('a').style.width, document.getElementById('b').style.width]);
    if (!exact) assert.deepEqual(w, ['951.062px', '600px'], 'the rounded value is still ours and follows the window; the other part is left alone');
    else assert.deepEqual(w, ['1351px', '600px'], 'with the exact test, as before');
    await p.close();
  }
  console.log('ok: a size written back rounded still follows the window');
} finally { await browser.close(); }
