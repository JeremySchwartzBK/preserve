// A film a press opens in a window of its own (a lightbox the page adds, with the provider's player in a frame) keeps
// a place the player starts in once the window shows, and lets go of when it closes (build.mjs openedFilms and
// EMBED_SCRIPT; gap row 239: the window used to open dark and empty). A frame that is on the page at rest, or one that
// is no film, is left as it was. Made-up markup. Usage: node test-build-opened-film.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { openedFilms, EMBED_SCRIPT } from './build.mjs';

const acts = JSON.stringify([{ k: 'c', t: ['0'], ch: {}, add: ['5'] }]);
const $ = cheerio.load(`<!doctype html><body><a href="#film" data-pv-at="0">Play</a>
<div id="rest"><iframe src="https://player.vimeo.com/video/111"></iframe></div>
<div id="win" data-pv-at="5" style="display:none;position:fixed;left:0;top:0;width:800px;height:450px"><div id="hold" style="width:800px;height:450px"><iframe class="fb" data-pv-at="6" src="//player.vimeo.com/video/465523322?autoplay=1&amp;hd=1"></iframe></div>
<iframe id="other" src="https://example.com/form"></iframe></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${acts}</script></body>`);
assert.equal(openedFilms($), 1, 'one film in a window a press adds');
assert.equal($('#rest iframe').length, 1, 'a frame on the page at rest is left alone');
assert.equal($('#other').length, 1, 'so is a frame that is no film');
const box = $('#hold > div');
assert.equal(box.length, 1); assert.equal(box.attr('data-pv-at'), '6'); assert.equal(box.attr('class'), 'fb');
assert.deepEqual(JSON.parse(box.attr('data-pv-embed')), { p: 'vimeo', id: '465523322' });
assert.equal(box.attr('data-pv-embed-auto'), '');

// A window that was on the page all along, where the press adds only the frame (Hikeep, Shopify, 2026-12-23).
const $2 = cheerio.load(`<!doctype html><body><button data-pv-at="0">Play video</button>
<div id="pop" style="display:none"><div id="in"><iframe data-pv-at="7" src="https://www.youtube.com/embed/k76cbAPwj8k?autoplay=1"></iframe></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['0'], ch: {}, add: ['7'] }])}</script></body>`);
assert.equal(openedFilms($2), 1, 'a frame that is itself what the press adds');
assert.deepEqual(JSON.parse($2('#in > div').attr('data-pv-embed')), { p: 'youtube', id: 'k76cbAPwj8k' });
assert.equal($2('#in > div').attr('data-pv-at'), '7');

// A theme that hides every empty box (div:empty{display:none}, Shopify's Dawn; Hikeep, 2026-12-29): the player's box is
// empty until the player starts, and must show all the same. Other platforms only.
const emptyHidden = (off) => {
  process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = 'filmBoxShown';
  const d = cheerio.load(`<!doctype html><head><style>div:empty{display:none}</style></head><body><button data-pv-at="0">Play video</button>
<div id="pop" style="display:none"><div id="in" style="width:320px;height:180px"><iframe data-pv-at="7" src="https://www.youtube.com/embed/k76cbAPwj8k?autoplay=1"></iframe></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['0'], ch: {}, add: ['7'] }])}</script></body>`);
  openedFilms(d); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF; return d;
};
const $3 = emptyHidden(false), $4 = emptyHidden(true);
assert.equal($3('#in > div').attr('data-pv-hide'), 'block', 'the script that opens the window shows the box as a box');

const b = await launch();
try {
  for (const [d, want] of [[$3, 1], [$4, 0]]) {
    const p = await b.newPage();
    await p.route('**/www.youtube-nocookie.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'film' }));
    await p.route('http://copy.test/', (r) => r.fulfill({ contentType: 'text/html', body: d.html().replace('</body>', EMBED_SCRIPT + '</body>') }));
    await p.goto('http://copy.test/');
    await p.evaluate(() => { document.getElementById('pop').style.display = 'block'; });
    await p.waitForTimeout(700);
    assert.equal(await p.evaluate(() => document.querySelectorAll('#in iframe[data-pv-runtime]').length), want, want ? 'the player starts although the page hides empty boxes' : 'without the rule it does not');
    await p.close();
  }
  const page = await b.newPage();
  await page.route('**/player.vimeo.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#123">film</body>' }));
  await page.route('**/example.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'x' }));
  await page.route('http://copy.test/', (r) => r.fulfill({ contentType: 'text/html', body: $.html().replace('</body>', EMBED_SCRIPT + '</body>') }));
  await page.goto('http://copy.test/');
  const frames = () => page.evaluate(() => [...document.querySelectorAll('#hold iframe[data-pv-runtime]')].map((f) => f.src));
  await page.waitForTimeout(400);
  assert.deepEqual(await frames(), [], 'nothing loads while the window is closed');
  await page.evaluate(() => { document.getElementById('win').style.display = 'block'; });
  await page.waitForTimeout(600);
  const got = await frames();
  assert.equal(got.length, 1, 'the player starts when the window shows'); assert.match(got[0], /player\.vimeo\.com\/video\/465523322\?autoplay=1/);
  await page.evaluate(() => { document.getElementById('win').style.display = 'none'; });
  await page.waitForTimeout(600);
  assert.deepEqual(await frames(), [], 'and is let go when the window closes');
  await page.evaluate(() => { document.getElementById('win').style.display = 'block'; });
  await page.waitForTimeout(600);
  assert.equal((await frames()).length, 1, 'opening it again starts it again');
} finally { await b.close(); }
console.log('ok');
process.exit(0);
