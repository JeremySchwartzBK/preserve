// A film's own play / pause button works in the copy (Altos Labs' hero "Play / Pause video", 2026-12-25). Capture
// leaves such a button unpressed (interact.mjs filmControls), so in the copy it did nothing and the film played on.
// The build ties it to the film beside it (build.mjs filmToggles and FTOG_SCRIPT): a press stops the film, the next
// starts it again. A play button in a link, one a capture step already answers, one with no film near it, and
// copies with the switch off or on Squarespace are left alone.
// Made-up markup. Usage: node test-build-film-toggles.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { filmToggles, FTOG_SCRIPT } from './build.mjs';

const film = fs.readFileSync(new URL('./fixtures/three-seconds.webm', import.meta.url));
const html = `<!doctype html><body style="margin:0">
<div id="hero" style="position:relative;height:400px"><video id="v" autoplay muted loop playsinline src="/film.webm" style="width:100%;height:100%"></video>
<div><div><button id="pp" aria-label="Play / Pause video" style="position:absolute;right:20px;bottom:20px;width:36px;height:36px"><svg class="icon icon-play" width="9" height="9"></svg><svg class="icon icon-pause" width="9" height="9" style="display:none"></svg></button></div></div></div>
<a href="/watch"><button id="inlink" aria-label="Play">play</button></a>
<button id="done" data-pv-vplay="" aria-label="Play">play</button>
<div id="far"><button id="lone" aria-label="Pause">pause</button></div>
<button id="menu" aria-label="Open menu">menu</button>
</body>`;

const was = process.env.PRESERVE_PLATFORM, off = process.env.PRESERVE_OFF;
try {
  delete process.env.PRESERVE_PLATFORM;
  assert.equal(filmToggles(cheerio.load(html)), 0, 'not on Squarespace copies');
  process.env.PRESERVE_PLATFORM = 'any';
  process.env.PRESERVE_OFF = 'filmToggles';
  assert.equal(filmToggles(cheerio.load(html)), 0, 'switch off');
  delete process.env.PRESERVE_OFF;

  const $ = cheerio.load(html);
  assert.equal(filmToggles($), 1, 'only the film\'s own button');
  assert.equal($('#pp').attr('data-pv-ftog'), $('#v').attr('data-pv-fkey'));
  for (const id of ['inlink', 'done', 'lone', 'menu']) assert.equal($(`#${id}`).attr('data-pv-ftog'), undefined, id);

  const b = await launch();
  try {
    const page = await b.newPage({ viewport: { width: 800, height: 600 } });
    await page.route('http://copy.test/film.webm', (r) => r.fulfill({ contentType: 'video/webm', body: film }));
    await page.route('http://copy.test/', (r) => r.fulfill({ contentType: 'text/html', body: $.html().replace('</body>', FTOG_SCRIPT + '</body>') }));
    await page.goto('http://copy.test/');
    await page.waitForFunction(() => !document.getElementById('v').paused, null, { timeout: 5000 });
    // Its picture says what a press would do, though the page was saved before the film had started (Sharge, 2026-12-27).
    const shows = () => page.evaluate(() => ['play', 'pause'].filter((k) => getComputedStyle(document.querySelector('#pp .icon-' + k)).display !== 'none').join());
    assert.equal(await shows(), 'pause', 'the film runs: pause shows');
    await page.click('#pp');
    assert.equal(await page.evaluate(() => document.getElementById('v').paused), true, 'a press stops the film');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.getElementById('v').paused), true, 'and it stays stopped');
    assert.equal(await shows(), 'play', 'stopped: play shows');
    await page.click('#pp');
    await page.waitForFunction(() => !document.getElementById('v').paused, null, { timeout: 3000 });
    console.log('ok: a film\'s own play / pause button stops and starts it in the copy');
  } finally { await b.close(); }
} finally {
  if (was == null) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = was;
  if (off == null) delete process.env.PRESERVE_OFF; else process.env.PRESERVE_OFF = off;
}
