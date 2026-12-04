// Videos start converting as soon as the first page HTML is in (video.mjs startVideos), and captureVideos picks the
// results up, starts any video found only later, and saves every web version and poster once.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startVideos, captureVideos, videoUrl, SIZES } from './video.mjs';

try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.log('skipped: no ffmpeg on this machine (the runner image has it)'); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-video-'));
const out = path.join(dir, 'copy');
fs.mkdirSync(path.join(out, 'raw'), { recursive: true });
// Two short local clips stand in for Squarespace's streams.
const clip = (name, colour) => { const f = path.join(dir, name + '.mp4'); execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=1280x720:rate=24,hue=h=${colour}`, '-t', '3', '-pix_fmt', 'yuv420p', f]); return f; };
const files = { a: clip('a', 0), b: clip('b', 120) };
const base = (k) => `https://video.squarespace-cdn.com/content/v1/x/${k}/`;
const asked = [];
const request = { get: async (u) => { asked.push(u); const k = u.split('/').at(-2); return { text: async () => `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1280x720\nfile://${files[k]}\n` }; } };
const mention = (k) => `<div data-config="{&quot;alexandriaUrl&quot;:&quot;${base(k)}{variant}&quot;}"></div>`;

let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };

fs.writeFileSync(path.join(out, 'server.html'), mention('a'));
const started = startVideos(out, mention('a'), request);
startVideos(out, mention('a'), request, started);
ok(started.size === 1, 'a video named twice starts once');
// Video b appears only in the page as the browser left it.
fs.writeFileSync(path.join(out, 'rendered-desktop.html'), mention('a') + mention('b'));
const manifest = {};
const report = await captureVideos(out, manifest, request, started);
ok(report.length === 2 && report.every((r) => r.ok), `both videos converted (${report.map((r) => r.error || 'ok').join(', ')})`);
ok(asked.length === 2, 'each stream fetched once');
for (const k of ['a', 'b']) for (const w of Object.values(SIZES)) for (const ext of ['mp4', 'webm', 'jpg']) {
  const m = manifest[videoUrl(base(k), w, ext)];
  ok(m && m.size > 1000 && fs.statSync(path.join(out, 'raw', m.file)).size === m.size, `${k} ${w} ${ext} saved`);
}
ok(!fs.existsSync(path.join(out, 'video-tmp')), 'working files cleared');
fs.rmSync(dir, { recursive: true, force: true });
if (bad) { console.log(bad, 'failed'); process.exit(1); }
console.log('all passed');
