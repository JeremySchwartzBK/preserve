// A background video whose player never gets its video: play() waits for good. The step that takes a frame of the
// playing video waited with it, and the whole capture sat there until its 20-minute limit (a YouTube background the
// provider would not start in our browser; 22nd of Never, 2026-12-16). The step gives up on the frame and the box
// still becomes a background video box. Usage: node test-capture-bgvideo-stalled.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, sleep } from './lib.mjs';
import { mediaBackgrounds } from './capture.mjs';

const ID = 'abcdefghijk';
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.route('https://stand.invalid/', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0"><div class="sqs-video-background" data-config-url="https://www.youtube.com/watch?v=${ID}" style="position:relative;height:500px"><div id="player"><iframe src="https://www.youtube.com/embed/${ID}?autoplay=1&mute=1&controls=0" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div></div>` }));
  await page.route('https://www.youtube.com/embed/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><video muted playsinline src="https://www.youtube.com/never.mp4"></video>' }));
  await page.route('https://www.youtube.com/never.mp4', () => {});  // never answered
  await page.goto('https://stand.invalid/', { waitUntil: 'domcontentloaded' }); await sleep(1000);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bgv-')); fs.mkdirSync(path.join(out, 'raw'));
  const request = { get: async () => ({ ok: () => false }) };
  const t0 = Date.now();
  const found = await Promise.race([mediaBackgrounds(page, request, out, {}), sleep(40000).then(() => null)]);
  assert.ok(found, 'the step comes back while the player still waits for its video');
  assert.ok(Date.now() - t0 < 30000, 'and soon: ' + (Date.now() - t0) + ' ms');
  assert.equal(found.videos.length, 1, 'the box is still taken as a background video: ' + JSON.stringify(found.videos));
  assert.ok(found.videos[0].id === ID && found.videos[0].frame === false, 'with no frame of our own: ' + JSON.stringify(found.videos[0]));
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-pv-bgvideo]').length), 1, 'and marked for the build');
  console.log('ok');
} finally { await browser.close(); }
process.exit(0);
