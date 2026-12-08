// Squarespace's own video player caught half set up (capture.mjs finishVideoPlayers, gap row 139): Styling With
// Kenzie's copy showed a darker, different frame under a grey circle with no triangle, because the snapshot came
// before the player put its chosen still in place and added the picture sheet its play button draws from. A player
// that never finishes is finished by us; one that finishes late is waited for and left as the site made it.
// Usage: node test-video-player-finish.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { launch } from './lib.mjs';
import { finishVideoPlayers } from './capture.mjs';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const srv = http.createServer((q, r) => { if (q.url.endsWith('/thumbnail')) { r.writeHead(200, { 'content-type': 'image/png' }); r.end(png); } else { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); } });
let html = '';
await new Promise((res) => srv.listen(0, res));
const base = `http://127.0.0.1:${srv.address().port}`;
const player = (late) => `<div class="ps-native-video" data-config-video='{"alexandriaUrl":"${base}/v/{variant}"}'><div class="native-video-player video-player">
<div class="plyr plyr--video plyr--paused plyr--stopped"><div class="plyr__video-wrapper"><video poster="first.jpg"></video><div class="plyr__poster"></div></div>
<button class="plyr__control plyr__control--overlaid"><svg><use xlink:href="#video-player__icon-play"></use></svg></button></div></div></div>
${late ? `<script>setTimeout(function(){var p=document.querySelector('.plyr');p.classList.add('plyr__poster-enabled');p.querySelector('.plyr__poster').style.backgroundImage='url(site.jpg)'},1500)</script>` : ''}`;
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-vpf-')); fs.mkdirSync(path.join(outDir, 'raw'));
const b = await launch();
try {
  const ctx = await b.newContext(); const p = await ctx.newPage();
  // Never finishes: our still, classes and triangle.
  html = `<!doctype html><body>${player(false)}</body>`; await p.goto(base + '/');
  const manifest = {};
  const r = await finishVideoPlayers(p, ctx.request, outDir, manifest);
  assert.equal(r.finished, 1); assert.equal(r.icon, true);
  const st = await p.evaluate(() => { const pl = document.querySelector('.plyr'); return [pl.classList.contains('plyr__poster-enabled'), pl.querySelector('.plyr__poster').style.backgroundImage, !!document.getElementById('video-player__icon-play')]; });
  assert.deepEqual(st, [true, `url("${base}/v/thumbnail")`, true]);
  assert.equal(manifest[`${base}/v/thumbnail`]?.ct, 'image/png', 'the still is kept for the copy');
  // Finishes late: waited for, left as the site made it.
  html = `<!doctype html><body>${player(true)}</body>`; await p.goto(base + '/');
  const r2 = await finishVideoPlayers(p, ctx.request, outDir, {});
  assert.equal(r2.finished, 0, 'the site finished its own player');
  assert.match(await p.evaluate(() => document.querySelector('.plyr__poster').style.backgroundImage), /site\.jpg/);
  // No Squarespace video player: nothing touched.
  html = '<!doctype html><body><video></video></body>'; await p.goto(base + '/');
  assert.deepEqual(await finishVideoPlayers(p, ctx.request, outDir, {}), { players: 0 });
  console.log('video player finish: ok');
} finally { await b.close(); srv.close(); }
