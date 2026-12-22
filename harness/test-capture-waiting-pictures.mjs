// An Instagram grid whose app draws it again when the window changes size: the fresh pictures show the app's 1 px
// stand-in and keep their real address under data-src until a scroll reaches them. The capture changes the window's
// size late on, no scroll follows, and every photo of Misfit Panda's grid was saved as a grey dot (Shopify held-back
// stores, 2026-12-22). Before the save each such picture is given its address and waited for; a spacer with no
// address waiting, and a dot that is meant to be a dot, are left alone. Usage: node test-capture-waiting-pictures.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { loadWaitingPictures } = await import('./capture.mjs');

const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><rect width="640" height="640" fill="#a63"/></svg>`;
const SITE = `<!doctype html><html><head><style>body{margin:0}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.grid img{width:100%;aspect-ratio:1}</style></head><body>
<div style="height:1600px">Top of the page</div>
<div class="grid">${[1, 2, 3, 4, 5, 6].map((i) => `<img class="lazy-image" src="${DOT}" data-src="https://cdn.test/p${i}.svg" alt="Post ${i}">`).join('')}</div>
<img id="spacer" src="${DOT}" style="width:200px;height:40px"><img id="pixel" src="${DOT}" data-src="https://cdn.test/t.svg" style="width:1px;height:1px">
</body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  let asked = 0;
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://cdn.test/**', (r) => { asked++; r.fulfill({ contentType: 'image/svg+xml', body: PHOTO }); });
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const res = await loadWaitingPictures(page);
  assert.deepEqual(res, { asked: 6, loaded: 6 }, JSON.stringify(res));
  assert.equal(asked, 6, 'each photo was fetched once');
  const now = await page.evaluate(() => ({ grid: [...document.querySelectorAll('.grid img')].map((i) => i.naturalWidth), spacer: document.getElementById('spacer').naturalWidth, pixel: document.getElementById('pixel').naturalWidth }));
  assert.deepEqual(now.grid, [640, 640, 640, 640, 640, 640], 'the grid shows its photos');
  assert.equal(now.spacer, 1, 'a spacer with no address waiting is left alone');
  assert.equal(now.pixel, 1, 'a picture drawn as a dot is left alone');
  assert.deepEqual(await loadWaitingPictures(page), { asked: 0, loaded: 0 }, 'nothing left to ask for');
  console.log('capture waiting pictures: ok');
} finally { await browser.close(); }
