// Off Squarespace a background video is the provider's own "background" player dropped straight into a box (Brandworks'
// project slideshow: Vimeo frames with background=1, one for desktop and one for phones per slide; Webflow round 2,
// 2026-12-10). The copy showed white boxes. capture.mjs mediaBackgrounds now treats such a box like Squarespace's
// background video: a still in the box, the video noted for build.mjs BGVIDEO_SCRIPT, the provider's frame not saved.
// Usage: node test-bgvideo-frame-box.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch } = await import('./lib.mjs');
const { mediaBackgrounds } = await import('./capture.mjs');

const gif = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const wrap = (src, extra = '') => `<div class="wrap" style="position:relative;height:0;padding-top:56.25%;overflow:hidden"><iframe src="${src}" style="position:absolute;inset:0;width:100%;height:100%"></iframe>${extra}</div>`;
const html = `<!doctype html><body>${wrap('https://player.vimeo.com/video/952304860?background=1')}${wrap('https://player.vimeo.com/video/952304860?background=1')}
${wrap('https://player.vimeo.com/video/111111111?h=abc123')}${wrap('https://player.vimeo.com/video/333333333?h=f366f9e4e8&badge=0&autopause=0&autoplay=1&loop=true&controls=0')}${wrap('https://player.vimeo.com/video/222222222?background=1', '<p>words over it</p>')}</body>`;
let asked = 0;
const request = { get: async () => { asked++; return { ok: () => true, json: async () => ({ thumbnail_url: gif, width: 1920, height: 800 }) }; } };
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bgv-')); fs.mkdirSync(path.join(out, 'raw'));
const b = await launch();
try {
  const page = await b.newPage();
  await page.route(/vimeo\.com/, (r) => r.fulfill({ contentType: 'text/html', body: '<p></p>' }));
  await page.setContent(html);
  const found = await mediaBackgrounds(page, request, out, {});
  assert.equal(found.videos.length, 3, 'both boxes of the one background video are found, and the one that plays by itself with no controls (Group1)');
  assert.equal(asked, 2, 'a still is fetched once per video');
  const got = await page.evaluate(() => [...document.querySelectorAll('.wrap')].map((w) => [w.getAttribute('data-pv-bgvideo'), w.querySelectorAll('iframe').length, w.querySelectorAll('img.pv-bgvideo-poster').length]));
  assert.deepEqual(got.slice(0, 2).map((g) => [JSON.parse(g[0]).id, JSON.parse(g[0]).ar, g[1], g[2]]), [['952304860', 2.4, 0, 1], ['952304860', 2.4, 0, 1]], 'each box holds the still and the note, not the frame');
  assert.deepEqual(got[2], [null, 1, 0], 'a player with controls is left as it is');
  assert.equal(JSON.parse(got[3][0]).h, 'f366f9e4e8', 'the private video keeps its key');
  assert.deepEqual(got[4], [null, 1, 0], 'a box that holds more than the frame is left as it is');
  console.log('bgvideo frame box: ok');
} finally { await b.close(); fs.rmSync(out, { recursive: true, force: true }); }
process.exit(0);
