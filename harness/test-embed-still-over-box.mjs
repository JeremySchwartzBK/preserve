// A film pasted in with the provider's own embed code (a box kept in shape by padding, the frame laid over it) keeps
// its box's size when the frame becomes a still: the still lies over the box as the frame did. In the flow it made the
// box twice as tall (wepropel.org, 2026-12-22: a 740px film's section came out 1,480px taller). And a player that
// says it will not play away from the site's own address is recognised, so the copy does not start it over the still.
// Usage: node test-embed-still-over-box.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { playerRefuses, fillsItsBox, stillHtml, liveShot, sheetsLost, frameWords, otherWords } from './embed-still.mjs';

assert.ok(playerRefuses('Sorry\n\nBecause of its privacy settings, this video cannot be played here.\n\nLearn More'));
assert.ok(playerRefuses('Video unavailable\nPlayback on other websites has been disabled by the video owner'));
assert.ok(!playerRefuses('Propel Manifiesto\n00:42'), 'a player that plays is not one that refuses');
assert.ok(!playerRefuses(''));
const flat = stillHtml({ file: 'a/x.webp', w: 600, h: 300 });
assert.ok(/aspect-ratio:600\/300/.test(flat) && !/position:absolute/.test(flat) && /cursor:pointer/.test(flat), 'a frame in the flow: as before');
assert.equal(stillHtml({ file: null, w: 600, h: 300 }), '<div class="preserve-embed-blank" style="width:100%;max-width:600px;height:300px"></div>', 'an empty box in the flow: as before');
assert.ok(!/cursor:pointer/.test(stillHtml({ file: 'a/x.webp', w: 600, h: 300, refused: true })), 'a film that cannot be started does not look pressable');
assert.equal(stillHtml({ file: null, w: 0, h: 0 }), '');
// A film that will not play here is marked, so picture comparisons leave its still out as they do a film (lib.mjs VIDEO_AREAS).
assert.ok(/ data-pv-film=""/.test(stillHtml({ file: 'a/x.webp', w: 600, h: 300, refused: true })) && !/data-pv-film/.test(flat), 'only the still of a film that refuses is marked');
{ const { VIDEO_AREAS } = await import('./lib.mjs'); assert.ok(VIDEO_AREAS.split(',').map((x) => x.trim()).includes('[data-pv-film]')); }

const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.setContent(`<!doctype html><body style="margin:0"><div id="sec"><div id="box" style="padding:56.25% 0 0 0;position:relative"><iframe id="over" srcdoc="x" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0"></iframe></div></div>
    <div id="sec2"><iframe id="flow" srcdoc="x" width="600" height="300" style="border:0;display:block"></iframe></div></body>`);
  const h = () => page.evaluate(() => [document.getElementById('sec').offsetHeight, document.getElementById('sec2').offsetHeight]);
  const before = await h();
  assert.deepEqual(before, [563, 300], 'the page as the site wrote it: ' + before);
  assert.equal(await page.$eval('#over', fillsItsBox), true, 'the frame laid over its box is seen as such');
  assert.equal(await page.$eval('#flow', fillsItsBox), false, 'a frame in the flow is not');
  await page.evaluate(([a, b, c]) => { document.getElementById('over').outerHTML = a; document.getElementById('flow').outerHTML = b; window.__old = c; },
    [stillHtml({ file: PIC, w: 1000, h: 563, fill: true }), stillHtml({ file: PIC, w: 600, h: 300 }), stillHtml({ file: PIC, w: 1000, h: 563 })]);
  assert.deepEqual(await h(), before, 'the stills take the room the frames took');
  const r = await page.$eval('#box img', (e) => { const q = e.getBoundingClientRect(); return [q.top, q.width, q.height]; });
  assert.deepEqual(r, [0, 1000, 562.5], 'the still covers the box: ' + r);
  // Without the fix (the still in the flow of the padded box) the section is twice as tall.
  await page.evaluate(() => { document.querySelector('#box img').outerHTML = window.__old; });
  assert.ok((await h())[0] > before[0] * 1.9, 'this page does double without the fix');
  // An empty box that stands in for a frame over its box lies over it too.
  await page.evaluate((a) => { document.querySelector('#box img').outerHTML = a; }, stillHtml({ file: null, w: 1000, h: 563, fill: true }));
  assert.deepEqual(await h(), before, 'the empty box too');

  // A player that draws (it cannot be saved as a page) is photographed on the live page, without the header pinned over
  // it. Our own copy of it, short of a stylesheet, is known by that and by the words it shows (frameLiveShot).
  const tracks = '<p>First song 1:19</p><p>Second tune 0:30</p><p>Third number 0:59</p>', warn = '<div class="old">Your browser is not supported, sorry, please try another one instead</div>';
  const site = async (css) => {
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await p.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><header style="position:fixed;top:0;left:0;right:0;height:60px;background:#f00"></header><iframe src="https://player.test/e" width="600" height="300" style="border:0;display:block"></iframe>' }));
    await p.route('https://player.test/**', (r) => (r.request().url().endsWith('.css') ? (css ? r.fulfill({ contentType: 'text/css', body: '.old{display:none}body{background:#036;color:#fff}' }) : r.fulfill({ status: 404, contentType: 'text/html', body: 'no' })) : r.fulfill({ contentType: 'text/html', body: `<link rel="stylesheet" href="/p.css"><body>${warn}${tracks}` })));
    await p.goto('https://site.test/', { waitUntil: 'load' }); return p;
  };
  const live = await site(true), ours = await site(false), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fshot-')), file = path.join(dir, 'frame-shots', 'desktop-1.png');
  assert.equal(await liveShot(live, await live.$('iframe'), file), 'desktop-1.png', 'the live player is photographed');
  const [r0, g0, b0] = await (await import('sharp')).default(file).extract({ left: 300, top: 10, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  assert.ok(r0 < 20 && b0 > 80, `the pinned header is not in the photo: ${[r0, g0, b0]}`);
  assert.equal(await live.$eval('header', (e) => e.style.visibility), '', 'and is back on the page after it');
  const words = JSON.parse(fs.readFileSync(file + '.json', 'utf8')).words, cf = await (await ours.$('iframe')).contentFrame();
  assert.ok(/First song/.test(words) && !/not supported/.test(words), 'the words it showed: ' + words);
  assert.equal(await cf.evaluate(sheetsLost), 1, 'our copy lost its stylesheet');
  assert.equal(await (await (await live.$('iframe')).contentFrame()).evaluate(sheetsLost), 0, 'the live one did not');
  assert.ok(otherWords(await cf.evaluate(frameWords), words), 'and shows other words');
  assert.ok(!otherWords('First song 1:19 Second tune 0:31 Third number 0:59', words), 'a clock that moved on is the same');
  assert.equal(await liveShot(ours, await ours.$('iframe'), file), null, 'a player that came without its styles is not photographed');
} finally { await browser.close(); }
console.log('embed still over its box: ok');
process.exit(0);
