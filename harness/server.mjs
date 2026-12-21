// Serves one captured site and its copies from a single local origin.
//   /<variant>/...              files the builder wrote (index.html, mobile.html, desktop.html)
//   /<variant>/x/<host>/<path>  captured assets, with per-variant rewriting (URLs, fonts, image resizing)
//   anything else               looked up as a path on the original site, else 404 (logged as a miss)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';

export function rewriteUrls(text, variant, hosts, siteHost) {
  for (const h of hosts) {
    const e = h.replace(/\./g, '\\.');
    const target = `/${variant}/x/${h}/`;
    text = text.replace(new RegExp(`(https?:)?//${e}/`, 'g'), target);
    text = text.replace(new RegExp(`(https?:)?\\\\/\\\\/${e}\\\\/`, 'g'), target.replace(/\//g, '\\/'));
  }
  if (siteHost) {
    const e = siteHost.replace(/\./g, '\\.');
    // Protocol-relative addresses too ("//shop.com/cdn/...", how Shopify themes link their own files).
    text = text.replace(new RegExp(`(https?:)?//${e}/`, 'g'), '/').replace(new RegExp(`(https?:)?\\\\/\\\\/${e}\\\\/`, 'g'), '\\/');
  }
  return text;
}

// Fonts from Squarespace's font library are served from the Google Fonts originals google-fonts.py fetched, never from
// Squarespace's files; a face Google doesn't have is not served at all (the quality check flags it). Adobe fonts from
// Squarespace's font menu are licensed to Squarespace, so they are never served either: google-fonts.py picks the same
// open family or a lookalike from Google Fonts in their place. The script also records every other font (owner uploads
// and the rest) for the review, so it runs for any page that loaded a font.
const LIBRARY_FONT = /\/fonts\/libraries\/sqsp\/|^https?:\/\/use\.typekit\.net\/af\//;
const ANY_FONT = (u, e) => /\.(woff2?|ttf|otf|eot)(\?|$)/i.test(u) || /font/.test(e?.ct || '') || LIBRARY_FONT.test(u);
function libraryFonts(siteDir, manifest) {
  const f = path.join(siteDir, 'fonts-google.json');
  // A capture sorted before the record existed (no "record") is sorted again, so rebuilds pick up the Adobe swap.
  const stale = fs.existsSync(f) && !('record' in JSON.parse(fs.readFileSync(f, 'utf8')));
  if ((!fs.existsSync(f) || stale) && Object.entries(manifest).some(([u, e]) => u.startsWith('http') && ANY_FONT(u, e))) {
    execFileSync('python3', [new URL('./google-fonts.py', import.meta.url).pathname, siteDir], { stdio: ['ignore', 'ignore', 'inherit'], timeout: 5 * 60e3 });
  }
  const fonts = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).fonts : {};
  return (abs) => { const r = fonts[abs.split('?')[0].replace(/^http:/, 'https:')]; return r ? { status: 200, ct: r.ct, file: `../fonts-google/${r.file}`, type: 'font' } : null; };
}

const IMG_HOSTS = /^(images\.squarespace-cdn\.com|static1\.squarespace\.com)$/;

export function startServer(siteDir, port, variants) {
  const manifest = JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8'));
  const info = JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-info.json'), 'utf8'));
  const siteOrigin = new URL(info.finalUrl || info.url).origin;
  const siteHost = new URL(siteOrigin).host;
  const hosts = [...new Set(Object.keys(manifest).filter((u) => u.startsWith('http')).map((u) => new URL(u).host))].filter((h) => h !== siteHost);
  const byPath = {}; // origin+path -> [urls]
  for (const u of Object.keys(manifest)) {
    if (!u.startsWith('http')) continue;
    const k = u.split('?')[0];
    (byPath[k] ||= []).push(u);
  }
  const misses = [];
  const cache = new Map();
  const cacheDir = path.join(siteDir, 'img-cache');
  fs.mkdirSync(cacheDir, { recursive: true });

  const google = libraryFonts(siteDir, manifest);
  // What a query says besides size and freshness, in a fixed order.
  const SIZE_KEY = /^(w|h|width|height|q|quality|format|fm|dpr|fit|auto|size|sz|s|resize|crop|scale|v|ver|version|t|ts|cb)$/i;
  const pick = (u) => { const q = u.split('#')[0].split('?')[1] || ''; return q.split('&').filter((kv) => kv && !SIZE_KEY.test(kv.split('=')[0])).sort().join('&'); };
  const lookup = (abs) => {
    if (LIBRARY_FONT.test(abs)) return google(abs);
    if (manifest[abs]) return manifest[abs];
    const alt = abs.startsWith('https:') ? 'http:' + abs.slice(6) : 'https:' + abs.slice(5);
    if (manifest[alt]) return manifest[alt];
    let list = byPath[abs.split('?')[0]] || byPath[alt.split('?')[0]];
    // The same file at another size stands in for a size the capture never fetched. Where the rest of the query picks
    // the file itself (one address serving every picture: "/_next/image?url=<picture>&w=<width>"; ramp.com's phone page
    // showed one bill list in five panels, 2026-12-12), only an entry for the same pick will do.
    if (list && new Set(list.map(pick)).size > 1) { const k = pick(abs); list = list.filter((u) => pick(u) === k); }
    if (list && list.length) return list.map((u) => manifest[u]).sort((a, b) => b.size - a.size)[0];
    return manifest['orig:' + abs.split('?')[0]] || null;
  };

  const send = (req, res, status, ct, body) => {
    const ae = req.headers['accept-encoding'] || '';
    const textual = /text|javascript|json|css|svg|xml/.test(ct);
    const h = { 'content-type': ct, 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' };
    if (textual && body.length > 1024 && ae.includes('br')) {
      const key = 'br:' + req.url;
      let z = cache.get(key);
      if (!z) { z = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }); cache.set(key, z); }
      h['content-encoding'] = 'br'; body = z;
    }
    res.writeHead(status, h); res.end(body);
  };

  async function resized(entry, url, accept, abs) {
    const m = /format=(\d+)w/.exec(url.search);
    const want = m ? +m[1] : 1500;
    const fmt = /image\/avif/.test(accept) ? 'avif' : /image\/webp/.test(accept) ? 'webp' : 'jpeg';
    const key = `${entry.file}-${want}.${fmt}`;
    const p = path.join(cacheDir, key);
    if (fs.existsSync(p)) return { body: fs.readFileSync(p), ct: `image/${fmt}` };
    const pw = p.replace(/\.\w+$/, '.webp');
    if (/gif/.test(entry.ct) && fmt !== 'jpeg' && fs.existsSync(pw)) return { body: fs.readFileSync(pw), ct: 'image/webp' };
    const src = fs.readFileSync(path.join(siteDir, 'raw', entry.file));
    if (/svg/.test(entry.ct)) return { body: src, ct: entry.ct };
    if (/gif/.test(entry.ct)) {
      // Animated GIFs are often the heaviest files on a page; animated WebP keeps the motion at a fraction of the size.
      if (fmt === 'jpeg') return { body: src, ct: entry.ct };
      const toWebp = async (b) => { let g = sharp(b, { animated: true }); const gm = await g.metadata(); if (gm.width > want) g = g.resize({ width: want }); return g.webp({ quality: 75, effort: 4 }).toBuffer(); };
      let body;
      try { body = await toWebp(src); } catch {
        // A long or large animation has more pixels over all its frames than sharp will read (guchagucha's intro GIF,
        // yarza twins' project GIFs, 2026-11-28), which left an empty box in the copy. Use the size the site itself
        // served nearest above the one asked for (the capture keeps each), made WebP when that one can be, else as it is.
        const sizes = (byPath[(abs || '').split('?')[0]] || []).map((u) => [+((/[?&]format=(\d+)w/.exec(u) || [])[1] || 0), manifest[u]]).filter(([w, e]) => w && e && /gif/.test(e.ct));
        const pick = sizes.filter(([w]) => w >= want).sort((a, b) => a[0] - b[0])[0] || sizes.sort((a, b) => b[0] - a[0])[0];
        const alt = pick ? fs.readFileSync(path.join(siteDir, 'raw', pick[1].file)) : src;
        const small = alt.length < src.length ? alt : src;
        try { body = await toWebp(small); } catch { return { body: small, ct: entry.ct }; }
        if (body.length >= small.length) return { body: small, ct: entry.ct };
        fs.writeFileSync(p.replace(/\.\w+$/, '.webp'), body);
        return { body, ct: 'image/webp' };
      }
      if (body.length >= src.length) return { body: src, ct: entry.ct };
      fs.writeFileSync(p.replace(/\.\w+$/, '.webp'), body);
      return { body, ct: 'image/webp' };
    }
    let img = sharp(src, { animated: false }).rotate();
    const meta = await img.metadata();
    if (meta.width > want) img = img.resize({ width: want });
    const body = await (fmt === 'avif' ? img.avif({ quality: 50, effort: 3 }) : fmt === 'webp' ? img.webp({ quality: 72 }) : img.jpeg({ quality: 78, mozjpeg: true })).toBuffer();
    fs.writeFileSync(p, body);
    return { body, ct: `image/${fmt}` };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const parts = url.pathname.split('/');
    const variant = variants[parts[1]] ? parts[1] : null;
    try {
      if (variant && parts[2] === 'x') {
        const host = parts[3];
        const rest = parts.slice(4).join('/');
        const abs = `https://${host}/${rest}${url.search}`;
        const opts = variants[variant];
        if (opts.resizeImages && IMG_HOSTS.test(host)) {
          const entry = manifest['orig:' + abs.split('?')[0]] || lookup(abs);
          if (entry && /image/.test(entry.ct)) { const r = await resized(entry, url, req.headers.accept || '', abs); return send(req, res, 200, r.ct, r.body); }
        }
        // A site's own CSS can glue two URLs together (seen on xanadu: "a.otfhttps://.../b.otf"). Browsers request the
        // glued path as-is and Squarespace still serves the first file, so undo our rewrite of the inner URL and retry.
        let entry = lookup(abs);
        if (!entry && rest.includes(`/${parts[1]}/x/`)) entry = lookup(`https://${host}/${rest.replace(new RegExp(`/${parts[1]}/x/`, 'g'), 'https://')}${url.search}`) || lookup(`https://${host}/${rest.split(`/${parts[1]}/x/`)[0]}`);
        if (!entry) { misses.push(`${variant} ${abs}`); return send(req, res, 404, 'text/plain', Buffer.from('miss')); }
        let body = fs.readFileSync(path.join(siteDir, 'raw', entry.file));
        if (/css|javascript|json|html/.test(entry.ct) || /\.(css|js)$/.test(rest)) {
          const key = `${variant}:${abs}`;
          let t = cache.get(key);
          if (!t) {
            t = rewriteUrls(body.toString('utf8'), variant, hosts, siteHost);
            if (opts.transformText) t = opts.transformText(t, entry.ct, abs);
            t = Buffer.from(t); cache.set(key, t);
          }
          body = t;
        }
        return send(req, res, 200, entry.ct || 'application/octet-stream', body);
      }
      if (variant) {
        let p = path.join(siteDir, 'variants', variant, parts.slice(2).join('/') || 'index.html');
        if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
        if (fs.existsSync(p)) {
          const ct = p.endsWith('.html') ? 'text/html; charset=utf-8' : p.endsWith('.css') ? 'text/css' : p.endsWith('.js') ? 'application/javascript' : 'application/octet-stream';
          return send(req, res, 200, ct, fs.readFileSync(p));
        }
      }
      // Root-relative request: try the original site's path.
      const entry = lookup(siteOrigin + url.pathname + url.search);
      if (entry && !/html/.test(entry.ct)) {
        let body = fs.readFileSync(path.join(siteDir, 'raw', entry.file));
        // A stylesheet on the site's own host names files by full address too, the same as one on any other host:
        // Woonhero's theme settings stylesheet gives its fonts as "//woonhero.nl/cdn/fonts/...", which stayed as written,
        // so the copy had neither its text font nor its icon font: no menu button, account, cart or search icons on a
        // phone (Shopify round 2, 2026-12-10). Other hosts are placed under the build that asked (the page it came from).
        if (/css/.test(entry.ct) || /\.css$/.test(url.pathname)) {
          let from = null; try { const v = new URL(req.headers.referer).pathname.split('/')[1]; if (variants[v]) from = v; } catch {}
          const key = `${from}:/${url.pathname}${url.search}`;
          let t = cache.get(key);
          if (!t) {
            t = rewriteUrls(body.toString('utf8'), from, from ? hosts : [], siteHost);
            if (from && variants[from].transformText) t = variants[from].transformText(t, entry.ct, siteOrigin + url.pathname + url.search);
            t = Buffer.from(t); cache.set(key, t);
          }
          body = t;
        }
        return send(req, res, 200, entry.ct, body);
      }
      misses.push(`${variant || '-'} ${req.method} ${url.pathname}${url.search}`.slice(0, 200));
      send(req, res, 404, 'text/plain', Buffer.from('miss'));
    } catch (e) {
      misses.push(`ERR ${req.url} ${e.message}`);
      res.writeHead(500); res.end();
    }
  });
  // Port 0 lets the system pick a free port, so several jobs can run side by side; the chosen one is returned.
  return new Promise((resolve) => server.listen(port, () => resolve({ server, port: server.address().port, misses, hosts, siteHost, siteOrigin })));
}
