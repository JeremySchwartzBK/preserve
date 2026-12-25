// A Vimeo or YouTube player pasted in as code (an embed block or code block, not Squarespace's video block) starts
// the provider's player in the copy, where it used to stay a still with nothing behind it (Minnie Bird's franchise
// film, 2026-12-21). One whose address starts it by itself without sound plays by itself once in view, muted and
// looping as asked, without taking the page's focus; any other waits for a tap. Frames that are no film, and films
// already handled (video blocks, background films), are left as they were (build.mjs embedFilms and EMBED_SCRIPT).
// Made-up markup. Usage: node test-build-embed-films.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { embedFilms, wistiaFilms, embedCovers, EMBED_SCRIPT } from './build.mjs';

const $ = cheerio.load(`<!doctype html><body><input id="field">
<div id="pad" style="height:1400px"></div>
<div id="auto" style="position:relative;width:640px;height:0;padding-bottom:56.25%"><iframe title="Franchising" src="https://player.vimeo.com/video/1187440682?autoplay=1&amp;muted=1&amp;loop=1&amp;title=0" style="position:absolute;top:0;left:0;width:100%;height:100%"></iframe></div>
<div id="tap" style="position:relative;width:640px;height:360px"><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></div>
<div id="done" data-pv-embed='{"p":"vimeo","id":"1"}'><div><iframe src="https://player.vimeo.com/video/2"></iframe></div></div>
<div id="other"><iframe src="https://example.com/form"></iframe></div></body>`);
assert.equal(embedFilms($), 2, 'two films pasted in as code');
assert.deepEqual(JSON.parse($('#auto').attr('data-pv-embed')), { p: 'vimeo', id: '1187440682', t: 'Franchising', m: 1, l: 1 });
assert.equal($('#auto').attr('data-pv-embed-auto'), '', 'autoplay + muted: plays by itself');
assert.deepEqual(JSON.parse($('#tap').attr('data-pv-embed')), { p: 'youtube', id: 'dQw4w9WgXcQ' });
assert.equal($('#tap').attr('data-pv-embed-auto'), undefined, 'plain player: waits for a tap');
assert.equal($('#done [data-pv-embed]').length, 0, 'a film already handled is left alone');
assert.equal($('#other').attr('data-pv-embed'), undefined, 'a frame that is no film is left alone');
// The copy's saved page has a still in each frame's place (export-static.mjs).
$('iframe').each((_, f) => { $(f).replaceWith('<img class="preserve-embed-still" style="display:block;width:100%">'); });

const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 800, height: 600 } });
  await page.route('**/player.vimeo.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#123">film</body>' }));
  await page.route('**/www.youtube-nocookie.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#321">film</body>' }));
  await page.route('http://copy.test/', (r) => r.fulfill({ contentType: 'text/html', body: $.html().replace('</body>', EMBED_SCRIPT + '</body>') }));
  await page.goto('http://copy.test/');
  await page.focus('#field');
  const frames = (id) => page.evaluate((id) => [...document.querySelectorAll(`#${id} iframe[data-pv-runtime]`)].map((f) => f.src), id);
  await page.waitForTimeout(400);
  assert.deepEqual(await frames('auto'), [], 'nothing loads out of view');
  await page.evaluate(() => document.getElementById('auto').scrollIntoView());
  await page.waitForTimeout(600);
  const got = await frames('auto');
  assert.equal(got.length, 1, 'the film starts once in view');
  assert.match(got[0], /player\.vimeo\.com\/video\/1187440682\?autoplay=1.*&muted=1&loop=1/);
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'field', 'starting by itself takes no focus');
  assert.deepEqual(await frames('tap'), [], 'the plain player waits');
  await page.evaluate(() => document.getElementById('tap').scrollIntoView()); await page.waitForTimeout(200);
  await page.click('#tap');
  await page.waitForTimeout(300);
  const t = await frames('tap');
  assert.equal(t.length, 1); assert.match(t[0], /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?autoplay=1/); assert.doesNotMatch(t[0], /mute=1/, 'a tapped film plays with sound');
  // Bunny Stream's player, on other platforms (Diane Hill, 2026-12-22): the same, by its library and video.
  const BUN = '<div id="bun" style="position:relative;width:640px;height:360px"><iframe src="/x/iframe.mediadelivery.net/embed/580075/51c1116c-67bb-4452-b382-b25111ae903c?autoplay=true&amp;loop=true&amp;muted=true&amp;preload=true" style="position:absolute;top:0;height:100%;width:100%"></iframe></div>';
  const was = process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_PLATFORM;
  assert.equal(embedFilms(cheerio.load(BUN)), 0, 'not on Squarespace yet');
  process.env.PRESERVE_PLATFORM = 'shopify';
  const $b = cheerio.load(`<!doctype html><body>${BUN}</body>`);
  assert.equal(embedFilms($b), 1);
  if (was == null) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = was;
  assert.deepEqual(JSON.parse($b('#bun').attr('data-pv-embed')), { p: 'bunny', id: '51c1116c-67bb-4452-b382-b25111ae903c', lib: '580075', m: 1, l: 1 });
  assert.equal($b('#bun').attr('data-pv-embed-auto'), '');
  $b('iframe').each((_, f) => { $b(f).replaceWith('<img class="preserve-embed-still" style="display:block;width:100%">'); });
  await page.route('**/iframe.mediadelivery.net/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#231">film</body>' }));
  await page.route('http://copy.test/bunny', (r) => r.fulfill({ contentType: 'text/html', body: $b.html().replace('</body>', EMBED_SCRIPT + '</body>') }));
  await page.goto('http://copy.test/bunny'); await page.waitForTimeout(600);
  const bf = await frames('bun');
  assert.equal(bf.length, 1, 'starts by itself in view'); assert.equal(bf[0], 'https://iframe.mediadelivery.net/embed/580075/51c1116c-67bb-4452-b382-b25111ae903c?autoplay=true&preload=true&responsive=true&muted=true&loop=true');
  // Wistia's player, on other platforms (Guardian Direct, 2026-12-23): its box starts Wistia's player in a frame.
  const WIS = '<div id="wpad" style="height:1400px"></div><div id="wtap" style="position:relative;width:640px;height:360px"><div class="wistia_embed wistia_async_i8dwgmj3ei wistia_embed_initialized" style="width:100%;height:100%"><img class="preserve-embed-still" style="display:block;width:100%"></div></div>'
    + '<div id="wauto" style="position:relative;width:640px;height:360px"><div class="wistia_embed wistia_async_abc123xyz autoPlay=true muted=true endVideoBehavior=loop" style="width:100%;height:100%"></div></div>';
  const was2 = process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_PLATFORM;
  assert.equal(wistiaFilms(cheerio.load(WIS)), 0, 'not on Squarespace yet');
  process.env.PRESERVE_PLATFORM = 'any';
  const $w = cheerio.load(`<!doctype html><body>${WIS}</body>`);
  assert.equal(wistiaFilms($w), 2);
  process.env.PRESERVE_OFF = 'embedWistia'; assert.equal(wistiaFilms(cheerio.load(WIS)), 0, 'PRESERVE_OFF=embedWistia leaves them'); delete process.env.PRESERVE_OFF;
  if (was2 == null) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = was2;
  assert.deepEqual(JSON.parse($w('#wtap .wistia_embed').attr('data-pv-embed')), { p: 'wistia', id: 'i8dwgmj3ei' });
  assert.equal($w('#wauto .wistia_embed').attr('data-pv-embed-auto'), '', 'a silent self-starting one plays by itself');
  await page.route('**/fast.wistia.net/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#132">film</body>' }));
  await page.route('http://copy.test/wistia', (r) => r.fulfill({ contentType: 'text/html', body: $w.html().replace('</body>', EMBED_SCRIPT + '</body>') }));
  await page.goto('http://copy.test/wistia'); await page.waitForTimeout(300);
  const wf = (sel) => page.evaluate((s) => [...document.querySelectorAll(s + ' iframe[data-pv-runtime]')].map((f) => f.src), sel);
  assert.deepEqual(await wf('#wtap'), [], 'waits for a press');
  await page.evaluate(() => document.getElementById('wtap').scrollIntoView()); await page.waitForTimeout(200);
  await page.click('#wtap .wistia_embed'); await page.waitForTimeout(300);
  assert.deepEqual(await wf('#wtap'), ['https://fast.wistia.net/embed/iframe/i8dwgmj3ei?autoPlay=true&playsinline=true'], 'a press starts it with sound');
  await page.evaluate(() => document.getElementById('wauto').scrollIntoView()); await page.waitForTimeout(600);
  assert.deepEqual(await wf('#wauto'), ['https://fast.wistia.net/embed/iframe/abc123xyz?autoPlay=true&playsinline=true&muted=true&silentAutoPlay=allow&endVideoBehavior=loop'], 'the silent one starts by itself, looping');
  // A textless play button the site laid over the film (Guardian Direct's posterShield): a press on it starts the film.
  const COV = '<div id="cpad" style="height:1400px"></div><div id="cv" style="position:relative;width:640px;height:360px"><div><div class="wistia_embed wistia_async_g11bh10b0t" style="width:100%;height:100%"></div></div>'
    + '<button type="button" class="video_posterShield__N90Wu" aria-label="Play video: Maria" style="position:absolute;inset:0;width:100%;height:100%;z-index:5;background:transparent;border:0"></button>'
    + '<button type="button" class="cta">Watch the story</button></div>';
  process.env.PRESERVE_PLATFORM = 'any';
  const $c = cheerio.load(`<!doctype html><body>${COV}</body>`);
  assert.equal(wistiaFilms($c), 1); assert.equal(embedCovers($c), 1, 'the textless play button over it is tied to it');
  assert.equal($c('.video_posterShield__N90Wu').attr('data-pv-embed-go'), $c('#cv .wistia_embed').attr('data-pv-embed-key'));
  assert.equal($c('.cta').attr('data-pv-embed-go'), undefined, 'a button with words is left alone');
  process.env.PRESERVE_OFF = 'embedCover'; const $c2 = cheerio.load(COV); wistiaFilms($c2); assert.equal(embedCovers($c2), 0, 'PRESERVE_OFF=embedCover'); delete process.env.PRESERVE_OFF;
  if (was2 == null) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = was2;
  await page.route('http://copy.test/cover', (r) => r.fulfill({ contentType: 'text/html', body: $c.html().replace('</body>', EMBED_SCRIPT + '</body>') }));
  await page.goto('http://copy.test/cover'); await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('cv').scrollIntoView()); await page.waitForTimeout(200);
  await page.click('.video_posterShield__N90Wu'); await page.waitForTimeout(300);
  assert.deepEqual(await wf('#cv'), ['https://fast.wistia.net/embed/iframe/g11bh10b0t?autoPlay=true&playsinline=true'], 'a press on the button laid over it starts the film');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.video_posterShield__N90Wu')).pointerEvents), 'none', 'the button steps aside so the player can be used');
} finally { await b.close(); }
console.log('build-embed-films: ok');
process.exit(0);
