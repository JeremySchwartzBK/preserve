// A video left in the copy with an address that only worked in the tab it was saved from (blob:) and no file beside it
// shows an empty player. The check says so without comparing with the live page: on the site it was found on, the
// check's own browser could not play the live video, so the live page looked just as still (a Squarespace template's
// first-screen video, 2026-12-23; the player had been saved twice, once for each range of widths, and only one of
// the two was given the video's files). A video that waits for its files (source data-pv-src) is not one of these.
// With PRESERVE_OFF=deadVideo nothing is reported, as before.
// Usage: node test-behavior-dead-video.mjs   (needs Playwright's Chromium)
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, compareBehavior } from './behavior.mjs';

const page = (kind) => `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}section{height:700px}video{display:block;width:800px;height:450px;background:#888}</style>
<section data-section-id="s1"><div class="sqs-block" id="block-film">${kind === 'dead' ? '<video muted loop playsinline autoplay src="blob:/c566a0eb-ad75-4f43-b521-69d72dbc7a0c"></video>'
    : kind === 'waiting' ? '<video muted loop playsinline preload="none" data-pv-defer src="blob:/c566a0eb-ad75-4f43-b521-69d72dbc7a0c"><source data-pv-src="a/film.mp4" type="video/mp4"></video>'
    : '<video muted loop playsinline></video>'}</div></section>
<section data-section-id="s2"></section>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url.split('/')[1])); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const live = await probeBehavior(b, `${base}/live`, 'desktop');
  const dead = await probeBehavior(b, `${base}/dead`, 'desktop'), waiting = await probeBehavior(b, `${base}/waiting`, 'desktop');
  assert.equal(dead.videos.length, 1, 'the video is seen: ' + JSON.stringify(dead.videos));
  assert.equal(dead.videos[0].dead, 1, 'and noted as having no file to play: ' + JSON.stringify(dead.videos[0]));
  const lost = compareBehavior(live, dead, 'desktop')['video-not-playing'];
  assert.equal(lost.length, 1, 'reported: ' + JSON.stringify(lost));
  assert.match(lost[0].detail, /no file to play/);
  assert.ok(!waiting.videos[0]?.dead, 'a video that waits for its files is not: ' + JSON.stringify(waiting.videos));
  assert.equal(compareBehavior(live, waiting, 'desktop')['video-not-playing'].length, 0);
  assert.equal(compareBehavior(live, live, 'desktop')['video-not-playing'].length, 0, 'a video with nothing to play and no dead address is left alone');
  process.env.PRESERVE_OFF = 'deadVideo';
  assert.equal(compareBehavior(live, dead, 'desktop')['video-not-playing'].length, 0, 'switched off: as before');
  delete process.env.PRESERVE_OFF;
  console.log('behavior dead video: ok');
} finally { await b.close(); srv.close(); }
process.exit(0);
