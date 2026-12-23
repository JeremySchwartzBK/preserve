// A silent film a Mux player starts by itself (autoplay, muted: Harvey's looping previews, custom-built sites, round
// 4, 2026-12-23) is saved from its stream as plain film files, as Squarespace's are (video.mjs findMuxFilms,
// startVideos), and the copy plays them in the player's place (export-static.mjs). A player that waits to be pressed
// and a signed stream are left alone. Here the stream's list is served from this machine.
// Usage: node test-video-mux.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';

try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.log('skipped: no ffmpeg on this machine (the runner image has it)'); process.exit(0); }
process.env.no_proxy = [process.env.no_proxy, '127.0.0.1'].filter(Boolean).join(',');
const { findMuxFilms, startVideos, captureVideos, videoUrl, muxBase, SIZES } = await import('./video.mjs');
let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };

// Which players count.
const page = `<mux-player playback-id="AAA111" autoplay muted loop class="x"></mux-player>
<mux-player playback-id="AAA111" thumbnail-time="1"></mux-player>
<mux-player playback-id="BBB222"></mux-player>
<mux-video playback-id="CCC333" autoplay="" muted=""></mux-video>
<mux-player playback-id="DDD444" autoplay muted playback-token="abc"></mux-player>`;
const found = findMuxFilms(page).map((f) => f.base);
ok(found.length === 2 && found.includes(muxBase('AAA111')) && found.includes(muxBase('CCC333')), 'only self-starting silent players with a public stream, once each: ' + JSON.stringify(found));
ok(findMuxFilms(page)[0].master === 'https://stream.mux.com/AAA111.m3u8', 'the stream list is read from its playback id');

// A stream, served here, saved as the usual files.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-mux-'));
const hls = path.join(dir, 'hls'); fs.mkdirSync(hls);
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25', '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-f', 'hls', '-hls_time', '1', '-hls_list_size', '0', path.join(hls, 'v.m3u8')]);
const srv = http.createServer((q, r) => { const p = path.join(hls, path.basename(q.url.split('?')[0])); if (!fs.existsSync(p)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(p)); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const at = `http://127.0.0.1:${srv.address().port}`;
const master = `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\n${at}/v.m3u8\n`;
const asked = [];
const request = { get: async (u) => { asked.push(u); return { text: async () => master }; } };
const out = path.join(dir, 'copy'); fs.mkdirSync(path.join(out, 'raw'), { recursive: true });
const manifest = {};
try {
  const started = startVideos(out, '<mux-player playback-id="AAA111" autoplay muted loop></mux-player>', request);
  const rep = await captureVideos(out, manifest, request, started);
  ok(asked[0] === 'https://stream.mux.com/AAA111.m3u8', 'the Mux stream list was asked for');
  ok(rep.length === 1 && rep[0].ok, 'the stream was saved: ' + JSON.stringify(rep).slice(0, 300));
  for (const w of Object.values(SIZES)) for (const ext of ['mp4', 'webm', 'jpg']) ok(manifest[videoUrl(muxBase('AAA111'), w, ext)]?.type === 'video-file', `${w} ${ext} is in the capture`);
  const keep = process.env.PRESERVE_OFF; process.env.PRESERVE_OFF = 'muxFilms';
  ok(startVideos(path.join(dir, 'off'), page, request).size === 0, 'PRESERVE_OFF=muxFilms leaves them as stills');
  process.env.PRESERVE_OFF = keep || '';
} finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
if (bad) { console.log(`${bad} failed`); process.exit(1); }
console.log('video-mux: ok');
