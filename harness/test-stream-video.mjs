// A film the site's code feeds to the page in pieces (a stream played through the browser's media source) is saved as
// plain files: its <video>, holding an address that means something only in the page that made it ("blob:..."), is
// marked with the stream's playlist (video.mjs markStreamVideos) and, afterwards, given the saved file for its layout
// (streamVideos). The film behind Kelly Agency's dark section stayed flat black in the copy (Webflow working set,
// 2026-12-23).
// Usage: node test-stream-video.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch } from './lib.mjs';
import { markStreamVideos, streamsSeen, streamVideos, SIZES } from './video.mjs';

// The stream is made, and converted, with ffmpeg: the test machines have none (the runner image has it).
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.log('skipped: no ffmpeg on this machine (the runner image has it)'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-stream-'));
const hls = path.join(dir, 'hls'); fs.mkdirSync(hls);
// A three-second stream in two sizes, with a playlist that lists both and a still-frame line as real ones do.
for (const [n, w, h] of [['lo', 320, 180], ['hi', 640, 360]]) execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=size=${w}x${h}:rate=10`, '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '10', '-hls_time', '1', '-hls_playlist_type', 'vod', '-hls_segment_filename', path.join(hls, `${n}-%d.ts`), path.join(hls, `${n}.m3u8`)]);
fs.writeFileSync(path.join(hls, 'main.m3u8'), '#EXTM3U\n\n#EXT-X-STREAM-INF:BANDWIDTH=200000,RESOLUTION=320x180\nlo.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=600000,RESOLUTION=640x360\nhi.m3u8\n\n#EXT-X-I-FRAME-STREAM-INF:BANDWIDTH=4000,RESOLUTION=320x180,URI="lo_iframe.m3u8"\n#EXT-X-I-FRAME-STREAM-INF:BANDWIDTH=8000,RESOLUTION=640x360,URI="hi_iframe.m3u8"\n');
const pageHtml = (kind) => `<!doctype html><html><body><main>
${kind === 'named' ? `<div class="wrap" data-video-src="__BASE__/hls/main.m3u8?v=1&amp;x=2"><div><video class="a" muted loop playsinline preload="none"></video></div></div><video class="plain" src="/plain.mp4"></video>` : ''}
${kind === 'one' ? '<div><video class="a" muted loop playsinline></video></div>' : ''}
${kind === 'two' ? '<div><video class="a" muted></video></div><div><video class="b" muted></video></div>' : ''}
</main><script>for (const v of document.querySelectorAll('video:not(.plain)')) v.src = URL.createObjectURL(new MediaSource());</script></body></html>`;
const srv = http.createServer((q, r) => {
  const p = q.url.split('?')[0];
  if (p.startsWith('/hls/')) { fs.readFile(path.join(dir, p), (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('content-type', p.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t'); r.end(d); } }); return; }
  r.setHeader('content-type', 'text/html'); r.end(pageHtml(p.slice(1)).replace('__BASE__', `http://localhost:${srv.address().port}`));
}).listen(0);
const b = await launch();
try {
  const base = `http://localhost:${srv.address().port}`, stream = `${base}/hls/main.m3u8`;
  const ctx = await b.newContext(); const page = await ctx.newPage();
  const mark = async (kind, seen) => { await page.goto(`${base}/${kind}`); const n = await page.evaluate(markStreamVideos, seen); return [n, await page.evaluate(() => [...document.querySelectorAll('video')].map((v) => v.getAttribute('data-pv-stream')))]; };
  // In the page.
  assert.deepEqual(await mark('named', []), [1, [`${stream}?v=1&x=2`, null]], 'the stream written on a part around the film; a film with a file of its own is left alone');
  const named = await page.evaluate(() => document.documentElement.outerHTML);
  assert.deepEqual(await mark('one', [stream]), [1, [stream]], 'one such film and one stream asked for');
  assert.deepEqual(await mark('one', [stream, stream + '2']), [0, [null]], 'two streams asked for: not guessed');
  assert.deepEqual(await mark('two', [stream]), [0, [null, null]], 'two such films: not guessed');
  // The streams a capture asked for: the playlist that lists streams, not the ones it lists.
  const out = path.join(dir, 'out'); fs.mkdirSync(path.join(out, 'raw'), { recursive: true });
  const manifest = {};
  for (const [i, f] of ['main.m3u8', 'hi.m3u8'].entries()) { fs.copyFileSync(path.join(hls, f), path.join(out, 'raw', 'f' + i)); manifest[`${base}/hls/${f}`] = { status: 200, ct: 'application/vnd.apple.mpegurl', file: 'f' + i, size: fs.statSync(path.join(hls, f)).size }; }
  assert.deepEqual(streamsSeen(out, manifest), [stream]);
  // Afterwards: plain files, and the saved pages' films pointed at them.
  fs.writeFileSync(path.join(out, 'rendered-desktop.html'), named); fs.writeFileSync(path.join(out, 'rendered-mobile.html'), named);
  const rep = await streamVideos(out, manifest, ctx.request);
  assert.equal(rep.length, 1); assert.ok(rep[0].ok, 'saved: ' + JSON.stringify(rep[0]));
  assert.equal(rep[0].source, '640x360', 'the larger stream, not a still-frame line');
  for (const [f, w] of [['rendered-desktop.html', SIZES.desktop], ['rendered-mobile.html', SIZES.mobile]]) {
    const tag = /<video\b[^>]*class="a"[^>]*>/.exec(fs.readFileSync(path.join(out, f), 'utf8'))[0];
    const src = /\ssrc="([^"]+)"/.exec(tag)[1], poster = /\sposter="([^"]+)"/.exec(tag)[1];
    assert.ok(src.startsWith(`${base}/hls/pv-`) && src.endsWith(`preserve-${w}.mp4`), `${f}: the film's address is the saved file for its layout (${src})`);
    assert.ok(!/blob:|preload="none"/.test(tag) && /\smuted/.test(tag) && /\sloop/.test(tag), 'the dead address is gone, the rest is kept');
    assert.ok(manifest[src] && manifest[src].size > 1000 && manifest[src].ct === 'video/mp4' && fs.statSync(path.join(out, 'raw', manifest[src].file)).size === manifest[src].size, 'the file is in the capture');
    assert.ok(manifest[poster] && manifest[poster].ct === 'image/jpeg', 'with a still to show first');
  }
  // The saved file plays.
  const src = /\ssrc="([^"]+)"/.exec(/<video\b[^>]*class="a"[^>]*>/.exec(fs.readFileSync(path.join(out, 'rendered-desktop.html'), 'utf8'))[0])[1];
  await page.route('**/pv-*preserve-*', (rt) => rt.fulfill({ status: 200, contentType: manifest[rt.request().url()].ct, body: fs.readFileSync(path.join(out, 'raw', manifest[rt.request().url()].file)) }));
  await page.goto(`${base}/none`); await page.setContent(`<video muted autoplay playsinline src="${src}"></video>`);
  await page.waitForFunction(() => { const v = document.querySelector('video'); return v.readyState >= 2 && v.videoWidth > 0; }, null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => document.querySelector('video').videoWidth), 640);
  // A stream that cannot be read leaves the page as it was.
  const bad = named.replace(/main\.m3u8/g, 'gone.m3u8'); fs.writeFileSync(path.join(out, 'rendered-desktop.html'), bad); fs.rmSync(path.join(out, 'rendered-mobile.html'));
  const rep2 = await streamVideos(out, manifest, ctx.request);
  assert.ok(rep2.length === 1 && !rep2[0].ok); assert.equal(fs.readFileSync(path.join(out, 'rendered-desktop.html'), 'utf8'), bad);
  console.log('ok: a film streamed in pieces is saved as plain files and plays in the copy');
} finally { await b.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
