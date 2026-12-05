// A video block meant to be clicked and watched (gap row 15, The Girls Who Gather): its sound is saved (video.mjs
// watchVideos), while autoplaying and background videos stay silent; and our player script (player.mjs) makes the
// block's own player markup work: it waits on its poster, a click plays it with sound, the time and seek bar follow,
// mute works, and a second click pauses.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { startVideos, captureVideos, watchVideos, videoUrl, SIZES } from './video.mjs';
import { PLAYER_SCRIPT } from './player.mjs';

try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.log('skipped: no ffmpeg on this machine (the runner image has it)'); process.exit(0); }
let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-watch-'));
const out = path.join(dir, 'copy');
fs.mkdirSync(path.join(out, 'raw'), { recursive: true });
const ffq = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);
// Squarespace serves the pictures and the sound as two streams; local files stand in for both.
const clip = (name, colour) => { const f = path.join(dir, name + '.mp4'); ffq('-f', 'lavfi', '-i', `testsrc2=size=1280x720:rate=24,hue=h=${colour}`, '-t', '10', '-pix_fmt', 'yuv420p', f); return f; };
const files = { w: clip('w', 0), b: clip('b', 120) };
const audio = path.join(dir, 'sound.m4a'); ffq('-f', 'lavfi', '-i', 'sine=frequency=440:duration=10', '-c:a', 'aac', audio);
const base = (k) => `https://video.squarespace-cdn.com/content/v1/x/${k}/`;
const request = { get: async (u) => { const k = u.split('/').at(-2); return { text: async () => `#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",DEFAULT=YES,URI="file://${audio}"\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1280x720,AUDIO="audio"\nfile://${files[k]}\n` }; } };
const cfg = (k) => `{&quot;alexandriaUrl&quot;:&quot;${base(k)}{variant}&quot;}`;
// w: a block with no autoPlay in its settings (watched with sound); b: an autoplaying block; g: a section background.
const html = `<div class="sqs-native-video" data-config-settings="{&quot;aspectRatio&quot;:&quot;auto&quot;}" data-config-video="${cfg('w')}"></div>` +
  `<div class="sqs-native-video" data-config-settings="{&quot;muted&quot;:true,&quot;autoPlay&quot;:true,&quot;loop&quot;:true}" data-config-video="${cfg('b')}"></div>` +
  `<div class="section-background" data-config-video-background="${cfg('b')}"></div>`;
ok([...watchVideos(html)].join() === base('w'), 'only the block that does not autoplay is one to watch');

fs.writeFileSync(path.join(out, 'server.html'), html);
const manifest = {};
const report = await captureVideos(out, manifest, request, startVideos(out, html, request));
ok(report.length === 2 && report.every((r) => r.ok), `both videos converted (${report.map((r) => r.error || 'ok').join(', ')})`);
ok(report.find((r) => r.base === base('w'))?.sound === true, 'the watched video reports its sound');
const streams = (k, w, ext) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', path.join(out, 'raw', manifest[videoUrl(base(k), w, ext)].file)], { encoding: 'utf8' }).trim().split('\n').sort().join(',');
for (const w of Object.values(SIZES)) for (const ext of ['mp4', 'webm']) {
  ok(streams('w', w, ext) === 'audio,video', `watched ${w} ${ext} has sound`);
  ok(streams('b', w, ext) === 'video', `autoplaying ${w} ${ext} is silent`);
}

// The player: the block's own markup (trimmed), its stylesheet's state rules, and our script.
const webm = fs.readFileSync(path.join(out, 'raw', manifest[videoUrl(base('w'), SIZES.desktop, 'webm')].file));
const page = `<!doctype html><style>
.plyr{position:relative;width:640px;height:360px;background:#000}.plyr video{width:100%;height:100%}
.plyr__poster{position:absolute;inset:0;background:#c00;opacity:0;pointer-events:none}.plyr--stopped .plyr__poster{opacity:1}
.plyr__control--overlaid{position:absolute;left:290px;top:150px;width:60px;height:60px;z-index:3}.plyr--playing .plyr__control--overlaid{opacity:0}
.plyr__controls{position:absolute;bottom:0;left:0;right:0;z-index:4;display:flex;gap:8px;background:#fff}.plyr--hide-controls .plyr__controls{opacity:0}
</style><div class="plyr plyr--video plyr--paused plyr--stopped video-player__container--click-to-play plyr__poster-enabled">
<button type="button" class="plyr__control plyr__control--overlaid" data-plyr="play" aria-pressed="false">Play</button>
<div class="plyr__controls"><div class="plyr__time--current">00:00</div><div class="plyr__time--duration">00:52</div>
<button type="button" class="plyr__control" data-plyr="mute">Mute</button><input data-plyr="volume" type="range" min="0" max="1" step="0.05" value="1">
<input data-plyr="seek" type="range" min="0" max="100" step="0.01" value="0"></div>
<div class="plyr__video-wrapper"><video playsinline preload="none" data-pv-player=""><source data-pv-src="v.webm" type="video/webm"></video><div class="plyr__poster"></div></div></div>
${PLAYER_SCRIPT}`;
const server = http.createServer((q, r) => { if (q.url.startsWith('/v.webm')) { r.writeHead(200, { 'content-type': 'video/webm', 'content-length': webm.length }); return r.end(webm); } r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); });
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
await p.goto(`http://localhost:${server.address().port}/`);
await p.waitForTimeout(800);
const st = () => p.evaluate(() => { const v = document.querySelector('video'), pl = document.querySelector('.plyr'); return { paused: v.paused, muted: v.muted, t: v.currentTime, cls: pl.className, now: document.querySelector('.plyr__time--current').textContent, dur: document.querySelector('.plyr__time--duration').textContent, seek: +document.querySelector('[data-plyr=seek]').value }; });
let s = await st();
ok(s.paused && /plyr--stopped/.test(s.cls), 'waits on its poster, as live');
await p.click('[data-plyr=play]'); await p.waitForTimeout(1600);
s = await st();
ok(!s.paused && !s.muted, `a click plays it with sound (paused ${s.paused}, muted ${s.muted})`);
ok(/plyr--playing/.test(s.cls) && !/plyr--stopped|plyr--paused/.test(s.cls), `the player shows it playing (${s.cls})`);
ok(s.now !== '00:00' && s.dur === '00:10' && s.seek > 2, `time and seek bar follow (${s.now} of ${s.dur}, ${s.seek.toFixed(1)}%)`);
await p.click('[data-plyr=mute]'); await p.waitForTimeout(200);
ok((await st()).muted, 'mute works');
await p.mouse.move(10, 10); await p.mouse.move(320, 100); await p.waitForTimeout(2400);
ok(/plyr--hide-controls/.test((await st()).cls), 'controls fade while it plays and the mouse is still');
await p.mouse.move(330, 110); await p.waitForTimeout(100);
ok(!/plyr--hide-controls/.test((await st()).cls), 'and come back when the mouse moves');
await p.mouse.click(320, 100); await p.waitForTimeout(300);
s = await st();
ok(s.paused && /plyr--paused/.test(s.cls), 'a click on the picture pauses it');
await browser.close(); server.close();
fs.rmSync(dir, { recursive: true, force: true });
if (bad) { console.log(bad, 'failed'); process.exit(1); }
console.log('video to watch: all passed');
