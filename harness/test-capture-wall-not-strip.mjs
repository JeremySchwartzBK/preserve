// A wall of tiles in several rows that a stylesheet animation carries sideways is not a slideshow strip (capture.mjs
// recordGalleries, the ticker watch): the copy showed a few huge photos in a row instead of the wall (gap row 219).
// One row of tiles drifting the same way is still taken as the ticker it is.
// Usage: node test-capture-wall-not-strip.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { recordGalleries } from './capture.mjs';

const tiles = (n, rows) => Array.from({ length: n }, (_, j) => `<div class="tile" style="position:absolute;left:${Math.floor(j / rows) * 250}px;top:${(j % rows) * 180}px;width:240px;height:171px;background:#${j % 2 ? '963' : '369'}"><img alt="" width="240" height="171" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="></div>`).join('');
const PAGE = `<!doctype html><body style="margin:0"><style>@keyframes carry{from{transform:translateX(0)}to{transform:translateX(-1500px)}}.carried{animation:carry 30s linear infinite}</style>
<div style="overflow:hidden;height:540px"><div id="wall" class="sqs-gallery-container carried" style="position:relative;height:540px;width:3000px">${tiles(24, 3)}</div></div>
<div style="overflow:hidden;height:171px;margin-top:40px"><div id="row" class="user-items-list-carousel carried" style="position:relative;height:171px;width:3000px">${tiles(10, 1)}</div></div></body>`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.goto('https://site.test/'); await sleep(500);
  const res = await recordGalleries(page);
  const marks = await page.evaluate(() => ({ wall: document.getElementById('wall').getAttribute('data-pv-gal'), row: document.getElementById('row').getAttribute('data-pv-gal') }));
  assert.ok(!marks.wall || !JSON.parse(marks.wall).strip, 'the wall in three rows is not given strip rules');
  assert.ok(marks.row && JSON.parse(marks.row).strip && JSON.parse(marks.row).strip.drift, `the single row is still a ticker (${JSON.stringify(res).slice(0, 300)})`);
  console.log('capture wall not strip: ok');
} finally { await browser.close(); }
