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
import { ruleOff } from './rules.mjs';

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

// Silent films a Mux player starts by itself (<mux-player>, <mux-video> with autoplay and muted: a looping preview
// over a "Play video" button). The player draws its film inside its own shadow root from a stream, so the copy had
// a still where Harvey's previews moved (custom-built sites, round 4, 2026-12-23). Its public stream is read from its
// playback id and saved like a Squarespace one. Signed streams (a playback token) are left as stills. A film the
// player waits to be pressed for stays a still too. -> [{ base, master }], base being the address the files go under.
export const MUX_SEL = 'mux-player[playback-id],mux-video[playback-id]';
export function muxBase(id) { return `https://stream.mux.com/${id}/`; }
export function findMuxFilms(html) {
  const out = new Map();
  for (const m of html.matchAll(/<mux-(?:player|video)\b[^>]*>/g)) {
    const tag = m[0], id = (/\splayback-id="([A-Za-z0-9]+)"/.exec(tag) || [])[1];
    if (!id || /\s(playback-token|tokens)=/.test(tag) || !/\sautoplay(=|\s|>)/.test(tag) || !/\smuted(=|\s|>)/.test(tag)) continue;
    out.set(muxBase(id), { base: muxBase(id), master: `https://stream.mux.com/${id}.m3u8` });
  }
  return [...out.values()];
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
// (Through the same web proxy as the browser, where there is one: ffmpeg reads http_proxy only.)
const FF_ENV = process.env.http_proxy || !process.env.HTTPS_PROXY ? process.env : { ...process.env, http_proxy: process.env.HTTPS_PROXY };
const ffAsync = (args) => new Promise((resolve, reject) => execFile('nice', ['-n', '10', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', ...args], { timeout: 600000, maxBuffer: 1 << 20, env: FF_ENV }, (e, _o, stderr) => (e ? reject(Object.assign(e, { stderr })) : resolve())));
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
// (A stream whose list is not at base + "playlist.m3u8" names it, masterUrl: a Mux one, or any stream a page plays
// that is not Squarespace's (streamVideos below). Of such a list only the stream lines are read (it can also list
// still-frame streams), one that lists the pieces itself is the stream, and so is a DASH list, which ffmpeg reads whole.)
async function convertVideo(base, request, tmp, watch = false, masterUrl = base + 'playlist.m3u8') {
  const r = { base, ok: false, ...(watch ? { sound: true } : {}) };
  const files = [];
  try {
    const t0 = Date.now();
    const own = masterUrl !== base + 'playlist.m3u8';
    const dash = own && /\.mpd(\?|$)/i.test(masterUrl);
    const master = dash ? '' : await (await request.get(masterUrl, { timeout: 30000 })).text();
    // Highest-resolution variant playlist (of a named list at most 1920 wide: we make 1280 at the most).
    const all = [...master.matchAll(own ? /#EXT-X-STREAM-INF:[^\n]*RESOLUTION=(\d+)x(\d+)[^\n]*\n+([^#\s]\S*)/g : /RESOLUTION=(\d+)x(\d+)[^\n]*\n(\S+)/g)].map((m) => ({ w: +m[1], h: +m[2], url: new URL(m[3], masterUrl).href })).sort((a, b) => b.w - a.w);
    let variants = own ? [...all.filter((v) => v.w <= 1920), ...all.filter((v) => v.w > 1920)] : all;
    if (own && !variants.length && (dash || /#EXTINF/.test(master))) variants = [{ w: 0, h: 0, url: masterUrl }];
    if (!variants.length) throw new Error('no variants in playlist');
    fs.mkdirSync(tmp, { recursive: true });
    const src = path.join(tmp, hash(base) + '.mp4');
    // A video to watch takes its sound along: Squarespace serves it as its own stream beside the pictures.
    const audio = watch && (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI="([^"]+)"/.exec(master) || [])[1];
    if (audio) await ff(['-i', variants[0].url, '-i', new URL(audio, masterUrl).href, '-map', '0:v:0', '-map', '1:a:0', '-t', String(WATCH_MAX_SECONDS), '-c', 'copy', src]);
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
  // PRESERVE_OFF=muxFilms: Mux players stay stills, as before.
  if (!ruleOff('muxFilms')) for (const f of findMuxFilms(html)) if (!started.has(f.base)) started.set(f.base, convertVideo(f.base, request, tmpDir(outDir), false, f.master));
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

// A film the site's code feeds to the page in pieces (a stream played through the browser's media source: hls.js and
// the like). Its <video> holds an address that means something only in the page that made it ("blob:..."), so the
// copy kept a dead address and the film's place stayed empty: the film behind Kelly Agency's dark section, the whole
// section flat black in the copy (Webflow working set, 2026-12-23). In the page: each such <video> is marked with the
// stream's playlist, read from an address written on the film or the parts around it, or, where the page has one
// such film and asked for one stream, that stream. Returns how many were marked.
export function markStreamVideos(seen) {
  const RX = /https?:\/\/[^\s"'<>]+\.(?:m3u8|mpd)(?:\?[^\s"'<>]*)?/i; let n = 0;
  const vids = [...document.querySelectorAll('video')].filter((v) => /^blob:/.test(v.currentSrc || v.getAttribute('src') || '') && !v.hasAttribute('data-pv-stream'));
  for (const v of vids) {
    let u = '';
    for (let a = v, i = 0; a && a !== document.body && i < 6 && !u; a = a.parentElement, i++) {
      if (i && a.querySelectorAll('video').length > 1) break;
      for (const at of a.attributes) { if (/^data-pv-/.test(at.name)) continue; const m = RX.exec(at.value); if (m) { u = m[0]; break; } }
    }
    if (!u && vids.length === 1 && seen && seen.length === 1) u = seen[0];
    if (u) { v.setAttribute('data-pv-stream', u); n++; }
  }
  return n;
}
// The streams a page asked for while it was captured: the playlists that list streams, or, with none of those, the
// ones that list pieces.
export function streamsSeen(outDir, manifest) {
  const lists = [], media = [];
  for (const [u, m] of Object.entries(manifest)) {
    if (!/mpegurl/i.test(m.ct || '') || !m.file || m.size > 500000) continue;
    let t = ''; try { t = fs.readFileSync(path.join(outDir, 'raw', m.file), 'utf8'); } catch { continue; }
    if (/#EXT-X-STREAM-INF/.test(t)) lists.push(u); else if (/#EXTINF/.test(t)) media.push(u);
  }
  return lists.length ? lists : media;
}
// Afterwards: each marked stream is joined into plain files the way Squarespace's are (convertVideo: desktop and phone
// sizes, a still to show first; silent when the film is, at most a minute then), and the saved pages' <video> get the
// file for their layout in place of the dead address. A stream that cannot be read (protected, gone) leaves the page
// as it was. PRESERVE_OFF=streamVideos (capture.mjs)
const STREAM_TAG = /<video\b[^>]*\bdata-pv-stream="([^"]+)"[^>]*>/g;
const unesc = (x) => x.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
export async function streamVideos(outDir, manifest, request) {
  const pages = ['rendered-desktop.html', 'rendered-mobile.html'].map((f) => path.join(outDir, f)).filter(fs.existsSync).map((f) => [f, fs.readFileSync(f, 'utf8')]);
  // (Not a stream the Squarespace path above already saves.)
  const own = pages.flatMap(([, h]) => findVideos(h));
  const want = new Map();
  for (const [, h] of pages) for (const m of h.matchAll(STREAM_TAG)) { if (own.some((b) => unesc(m[1]).startsWith(b))) continue; const u = unesc(m[1]), silent = /\smuted(=|\s|>)/.test(m[0]) || /\sdata-pv-played(=|\s|>)/.test(m[0]); want.set(u, (want.get(u) ?? true) && silent); }
  const report = [], done = new Map();
  const tmp = tmpDir(outDir) + '-stream';
  for (const [u, silent] of want) {
    const base = u.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'pv-' + hash(u).slice(0, 8) + '-';
    const { r, files } = await convertVideo(base, request, tmp, !silent, u);
    r.stream = u; report.push(r);
    for (const [a, p, ct] of files) {
      const body = fs.readFileSync(p), file = hash(a);
      fs.writeFileSync(path.join(outDir, 'raw', file), body);
      manifest[a] = { status: 200, ct, file, size: body.length, type: 'video-file' };
    }
    if (r.ok) { r.sizes = Object.fromEntries(files.map(([a]) => [a.slice(base.length), manifest[a].size])); done.set(u, base); }
  }
  for (const [f, h] of pages) {
    const size = /mobile/.test(path.basename(f)) ? SIZES.mobile : SIZES.desktop;
    const out = h.replace(STREAM_TAG, (tag, raw) => {
      const base = done.get(unesc(raw)); if (!base) return tag;
      let t = tag.replace(/\ssrc="blob:[^"]*"/, '').replace(/\spreload="none"/, '').replace(/^<video\b/, `<video src="${videoUrl(base, size, 'mp4')}"`);
      if (!/\sposter="[^"]+"/.test(t)) t = t.replace(/\sposter(="")?(?=[\s>])/, '').replace(/^<video\b/, `<video poster="${videoUrl(base, size, 'jpg')}"`);
      return t;
    });
    if (out !== h) fs.writeFileSync(f, out);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return report;
}

// Video and sound files the page plays straight from a file (a <video src="....mp4">: a Shopify theme's hero video, an
// owner's own player). The browser fetched only as much as it needed to start, so the recording held the first slice
// of the file, which no browser can play: Besame Cosmetics' "She Wrote The Book" banner was an empty box (first
// Shopify round, 2026-12-09; 1.7 MB kept of 20 MB). Each such file is fetched whole. A large MP4 is then saved the way
// our other videos are (H.264, at most 1280 wide, sound kept, start-up data first), so a 20 MB banner doesn't cost a
// visitor 20 MB; if that fails or doesn't come out smaller, the file is kept as it was.
export const WHOLE_MAX_BYTES = 150e6, LIGHTEN_OVER_BYTES = 6e6;

// A film or sound file whose bytes the browser would not hand over (a large file still coming in, or one it had
// already let go of: "No data found for resource with given identifier"). It used to be skipped, so the copy's <video>
// lost its address and showed its still picture for good: Poehland Media's hero film, 19 MB (Webflow round f5,
// 2026-12-23). Noted here as a slice of nothing, so wholeFiles fetches the file itself at the end; if that fails the
// note is taken away again and the copy is as before. Returns true when noted.
export function noteUnreadMedia(outDir, manifest, u, { status, headers = {}, type = '' }, hash) {
  const ct = headers['content-type'] || '';
  if (manifest[u] || (status !== 200 && status !== 206)) return false;
  if (type !== 'media' && !/^(video|audio)\//i.test(ct)) return false;
  if (/mpegurl|mp2t|dash/i.test(ct)) return false;
  const total = +((/\/(\d+)\s*$/.exec(headers['content-range'] || '') || [])[1] || 0) || (status === 200 ? +headers['content-length'] || 0 : 0);
  const file = hash(u);
  fs.writeFileSync(path.join(outDir, 'raw', file), '');
  manifest[u] = { status: 206, ct, file, size: 0, type: 'media', partial: total || 1, unread: true };
  return true;
}
export async function wholeFiles(outDir, manifest, request) {
  const report = [];
  const tmp = tmpDir(outDir) + '-whole';
  for (const [u, m] of Object.entries(manifest)) {
    if (!m.partial) continue;
    const r = { url: u, had: m.size, total: m.partial };
    report.push(r);
    // Pieces of a stream (HLS/DASH) are files of their own, never slices; and a file too big to keep is left alone.
    if (/mpegurl|mp2t|dash/i.test(m.ct || '') || m.partial > WHOLE_MAX_BYTES) { r.skipped = true; if (m.unread) { delete manifest[u]; fs.rmSync(path.join(outDir, 'raw', m.file), { force: true }); r.dropped = true; } continue; }
    try {
      const res = await request.get(u, { timeout: 180000 });
      if (res.status() !== 200) throw new Error('status ' + res.status());
      let body = await res.body(), ct = res.headers()['content-type'] || m.ct;
      if (body.length < m.partial) throw new Error(`got ${body.length} of ${m.partial} bytes`);
      if (body.length > LIGHTEN_OVER_BYTES && /video\/(mp4|quicktime)/i.test(ct)) {
        try {
          fs.mkdirSync(tmp, { recursive: true });
          const src = path.join(tmp, m.file + '.src'), out = path.join(tmp, m.file + '.mp4');
          fs.writeFileSync(src, body);
          await ff(['-i', src, '-t', String(WATCH_MAX_SECONDS), '-vf', `scale='min(${SIZES.desktop},iw)':-2`, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '27', '-maxrate', '1800k', '-bufsize', '3600k', '-preset', 'medium', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
          const light = fs.readFileSync(out);
          if (light.length > 1000 && light.length < body.length * 0.8) { r.lightened = light.length; body = light; ct = 'video/mp4'; }
        } catch (e) { r.lightenError = String(e.stderr || e.message || e).slice(0, 200); }
      }
      fs.writeFileSync(path.join(outDir, 'raw', m.file), body);
      Object.assign(m, { status: 200, ct, size: body.length }); delete m.partial;
      // The addresses that redirected here hold copies of the entry (capture.mjs record).
      for (const o of Object.values(manifest)) if (o !== m && o.file === m.file && o.partial) { Object.assign(o, { status: 200, ct, size: body.length }); delete o.partial; }
      delete m.unread; r.ok = true; r.size = body.length;
    } catch (e) {
      r.error = String(e.message || e).slice(0, 200);
      if (m.unread) { delete manifest[u]; fs.rmSync(path.join(outDir, 'raw', m.file), { force: true }); r.dropped = true; }
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return report;
}
