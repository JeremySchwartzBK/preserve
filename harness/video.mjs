// Squarespace native video (video blocks and section background videos), saved as plain files.
// Squarespace streams these as encrypted HLS pieces and its player only starts when the browser plays H.264,
// so the capture browser never loads them. Instead, read each video's address from the page, turn the stream
// into one file with ffmpeg, and make small web versions: H.264 MP4 (every browser) + VP9 WebM (smaller,
// and the only one open-source Chromium plays), at desktop (1280 wide) and phone (640 wide) sizes, plus a poster.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import sharp from 'sharp';

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
export const MAX_SECONDS = 60; // longer clips are cut; background loops are normally 10-30 s
// A video block a visitor clicks to watch (gap row 15) keeps its sound and its whole length, up to ten minutes.
export const WATCH_MAX_SECONDS = 600;
export const SIZES = { desktop: 1280, mobile: 640 };

// Every Squarespace video base URL (".../{variant}" with {variant} removed) referenced in the captured HTML.
export function findVideos(html) {
  const out = new Set();
  const t = html.replace(/&quot;/g, '"').replace(/\\\//g, '/');
  for (const m of t.matchAll(/"alexandriaUrl"\s*:\s*"(https:\/\/video\.squarespace-cdn\.com\/[^"]+?\/)\{variant\}"/g)) out.add(m[1]);
  return [...out];
}

// Video blocks meant to be clicked and watched: a video block (not a section background) whose own settings don't
// autoplay it. Squarespace leaves autoPlay out of the settings when it is off (The Girls Who Gather), and its player
// then waits on the poster and plays with sound. These keep their sound track; every other video is saved silent.
export function watchVideos(html) {
  const out = new Set();
  const t = html.replace(/&quot;/g, '"').replace(/\\\//g, '/');
  for (const m of t.matchAll(/<div\b[^>]*\bdata-config-video="(\{[^>]*?\})"[^>]*>/g)) {
    const tag = m[0];
    if (/data-config-video-background/.test(tag) || /class="[^"]*background/i.test(tag)) continue;
    const u = /"alexandriaUrl"\s*:\s*"(https:\/\/video\.squarespace-cdn\.com\/[^"]+?\/)\{variant\}"/.exec(tag); if (!u) continue;
    const st = /data-config-settings="(\{[^>]*?\})"/.exec(tag);
    let set = {}; try { set = JSON.parse(st ? st[1] : '{}'); } catch { continue; }
    if (set.autoPlay !== true) out.add(u[1]);
  }
  return out;
}

// Address of each saved file, under the video's own CDN path so the usual URL rewriting serves it from the copy.
export const videoUrl = (base, size, ext) => `${base}preserve-${size}.${ext}`;

// ffmpeg runs at lower priority (nice) and without blocking: videos are converted while the browser is still recording
// the page (startVideos), so a page with two long background videos no longer adds minutes at the end of the capture
// (State of Sage, 2026-12-04: about 2 of its 9 minutes were two videos converted one after the other at the end).
const ffAsync = (args) => new Promise((resolve, reject) => execFile('nice', ['-n', '10', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', ...args], { timeout: 600000, maxBuffer: 1 << 20 }, (e, _o, stderr) => (e ? reject(Object.assign(e, { stderr })) : resolve())));
const ff = ffAsync;

// The poster shows until the video has streamed in, which on a phone can take seconds. Many clips open on a black
// or blank frame (a fade in), so the first frame that has a picture in it is used: the first screen then looks
// complete straight away. A clip that is plain all the way through keeps its first frame.
const POSTER_AT = [0, 0.5, 1, 2, 3, 4, 6, 8];
export async function poster(src, scale, jpg) {
  for (const t of POSTER_AT) {
    try { await ff(['-ss', String(t), '-i', src, '-vf', scale, '-frames:v', '1', '-q:v', '4', jpg]); } catch { continue; }
    if (!fs.existsSync(jpg)) continue;
    const st = await sharp(fs.readFileSync(jpg)).greyscale().stats(); // a buffer: sharp caches by file name
    if (st.channels[0].stdev >= 10) return t;
    if (t === 0) fs.copyFileSync(jpg, jpg + '.first');
  }
  if (fs.existsSync(jpg + '.first')) fs.renameSync(jpg + '.first', jpg);
  return 0;
}

// One video: its stream joined into one file, then the four web versions and two posters. Returns the files made
// (address, path on disk, type) and a report line; nothing is written to the copy yet.
async function convertVideo(base, request, tmp, watch = false) {
  const r = { base, ok: false, ...(watch ? { sound: true } : {}) };
  const files = [];
  try {
    const t0 = Date.now();
    const master = await (await request.get(base + 'playlist.m3u8', { timeout: 30000 })).text();
    // Highest-resolution variant playlist.
    const variants = [...master.matchAll(/RESOLUTION=(\d+)x(\d+)[^\n]*\n(\S+)/g)].map((m) => ({ w: +m[1], h: +m[2], url: new URL(m[3], base + 'playlist.m3u8').href })).sort((a, b) => b.w - a.w);
    if (!variants.length) throw new Error('no variants in playlist');
    fs.mkdirSync(tmp, { recursive: true });
    const src = path.join(tmp, hash(base) + '.mp4');
    // A video to watch takes its sound along: Squarespace serves it as its own stream beside the pictures.
    const audio = watch && (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI="([^"]+)"/.exec(master) || [])[1];
    if (audio) await ff(['-i', variants[0].url, '-i', new URL(audio, base + 'playlist.m3u8').href, '-map', '0:v:0', '-map', '1:a:0', '-t', String(WATCH_MAX_SECONDS), '-c', 'copy', src]);
    else await ff(['-i', variants[0].url, '-t', String(watch ? WATCH_MAX_SECONDS : MAX_SECONDS), '-c', 'copy', src]);
    if (watch) r.sound = !!audio;
    r.source = `${variants[0].w}x${variants[0].h}`;
    await Promise.all(Object.values(SIZES).map(async (w) => {
      const scale = `scale='min(${w},iw)':-2`;
      const mp4 = path.join(tmp, `${hash(base)}-${w}.mp4`);
      const webm = path.join(tmp, `${hash(base)}-${w}.webm`);
      const jpg = path.join(tmp, `${hash(base)}-${w}.jpg`);
      // Background video is muted on the site, so audio is dropped. Bitrates are capped (~1 Mbps desktop, ~0.5 Mbps
      // phone): a background loop is texture, and the files stream in after the first screen anyway.
      const sound = (codec, rate) => (watch && r.sound ? ['-c:a', codec, '-b:a', rate] : ['-an']);
      await Promise.all([
        ff(['-i', src, ...sound('aac', '128k'), '-vf', scale, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '28', '-maxrate', w > 700 ? '1000k' : '500k', '-bufsize', w > 700 ? '2000k' : '1000k', '-preset', 'medium', '-movflags', '+faststart', mp4]),
        ff(['-i', src, ...sound('libopus', '96k'), '-vf', scale, '-c:v', 'libvpx-vp9', '-b:v', w > 700 ? '800k' : '400k', '-crf', '40', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '5', webm]),
        poster(src, scale, jpg),
      ]);
    }));
    for (const w of Object.values(SIZES)) for (const [ext, ct] of [['mp4', 'video/mp4'], ['webm', 'video/webm'], ['jpg', 'image/jpeg']]) files.push([videoUrl(base, w, ext), path.join(tmp, `${hash(base)}-${w}.${ext}`), ct]);
    r.seconds = (Date.now() - t0) / 1000;
    r.ok = true;
  } catch (e) {
    r.error = String(e.stderr || e.message || e).slice(0, 300);
  }
  return { r, files: r.ok ? files : [] };
}

const tmpDir = (outDir) => path.join(outDir, 'video-tmp');

// Start converting the videos a page's HTML names, without waiting. Called as soon as the first page HTML is in, so the
// work overlaps the browser's recordings; captureVideos picks the results up (and starts any video found later).
export function startVideos(outDir, html, request, started = new Map()) {
  const watch = watchVideos(html);
  for (const base of findVideos(html)) if (!started.has(base)) started.set(base, convertVideo(base, request, tmpDir(outDir), watch.has(base)));
  return started;
}

export async function captureVideos(outDir, manifest, request, started = new Map()) {
  const htmls = ['rendered-desktop.html', 'rendered-mobile.html', 'server.html'].map((f) => path.join(outDir, f)).filter(fs.existsSync).map((p) => fs.readFileSync(p, 'utf8'));
  for (const h of htmls) startVideos(outDir, h, request, started);
  const report = [];
  for (const job of started.values()) {
    const { r, files } = await job;
    report.push(r);
    for (const [u, p, ct] of files) {
      const body = fs.readFileSync(p);
      const file = hash(u);
      fs.writeFileSync(path.join(outDir, 'raw', file), body);
      manifest[u] = { status: 200, ct, file, size: body.length, type: 'video-file' };
    }
    if (r.ok) r.sizes = Object.fromEntries(files.map(([u]) => [u.slice(r.base.length), manifest[u].size]));
  }
  fs.rmSync(tmpDir(outDir), { recursive: true, force: true });
  return report;
}
