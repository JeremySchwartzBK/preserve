// Exports a frozen-opt copy as a folder of plain files for a static host (Cloudflare Pages).
//   <outRoot>/<site>/desktop.html, mobile.html   the two layouts
//   <outRoot>/<site>/a/<hash>.<ext>              every asset, content-hashed so it can be cached forever
// Images are written at every size the page lists (srcset), as WebP (all current browsers; no per-request negotiation).
// Pages are served extensionless (/site/mobile): Pages redirects *.html, which would cost a round trip.
// Usage: node export-static.mjs <siteDir> <site> <outRoot>
import { firstScreenImages, ownSizedPictures } from './first-screen.mjs';
import { BOX_FILM_FIT } from './box-films.mjs';
import { sizesAhead, sizesWithFiles, webAddress, useShownPictures, srcsetParts, pageLinksIn, dropSidewaysSizes } from './shown-picture.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import { startServer } from './server.mjs';
import { serverVariants, HEADER_SCRIPT, IMG_MAP } from './build.mjs';
import { intoView, PROFILES, launch, sleep, cssUrlRefs, cssUnescape, canvasStillFill, ownerRef, swapOwnerRefs, lateStyles, withoutAddresses, otherPlatform } from './lib.mjs';
import sharp from 'sharp';
import { frameDoc, PAGE_SCRIPT as FRAMES_SCRIPT } from './frames.mjs';
import { PLAYER_SCRIPT } from './player.mjs';
import { providerStill, blankShot, playerRefuses, fillsItsBox, heldOutOfFlow, stillHtml, BOT_WORDS, frameWords, sheetsLost, otherWords, playerAddress } from './embed-still.mjs';
import { ruleOff } from './rules.mjs';
import { MUX_SEL, muxBase, findMuxFilms, videoUrl } from './video.mjs';
import { animationData, playerSource } from './lottie.mjs';
import { lighterPng } from './png-lighter.mjs';

const [siteDir, site, outRoot] = process.argv.slice(2);
const VARIANT = 'frozen-opt';
const BREAKPOINT = 768;
const srv = await startServer(siteDir, 0, serverVariants());
const port = srv.port;
const base = `http://127.0.0.1:${port}`;
const assetDir = path.join(outRoot, site, 'a');
// The live site's address, for files the page uses that the capture never fetched: Squarespace serves files an owner
// uploads ("Link to file") at site-relative addresses like /s/logo.svg, which only redirect to its file storage.
let sourceOrigin = null;
try { sourceOrigin = new URL(JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-info.json'), 'utf8')).finalUrl).origin; } catch {}
fs.mkdirSync(assetDir, { recursive: true });

const EXT = { 'image/webp': 'webp', 'image/avif': 'avif', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'text/css': 'css', 'font/woff2': 'woff2', 'font/woff': 'woff', 'font/ttf': 'ttf', 'font/otf': 'otf', 'video/mp4': 'mp4', 'video/webm': 'webm', 'application/javascript': 'js', 'text/javascript': 'js', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico' };
const memo = new Map();
const misses = [];
let bytes = 0;

// Local copy-server URL -> public path of the exported file (null if the server doesn't have it).
function asset(abs) {
  abs = abs.split('#')[0];
  if (!memo.has(abs)) memo.set(abs, (async () => {
    // Asked for as the built page asks for it: a stylesheet on the site's own host names files on other hosts, and the
    // capture server places those only under the build the asking page is of (server.mjs). Without that, the export's
    // copy of the sheet kept "//cdn.shopify.com/..." as written and the clean-up took it out: the flag beside the
    // country name on Murs du Temps (Shopify working set, 2026-12-28). Other platforms only for now. PRESERVE_OFF=cssAsked
    const asker = otherPlatform() && !ruleOff('cssAsked') && abs.startsWith(base + '/') ? { referer: `${base}/${VARIANT}/desktop.html` } : {};
    const get = (u) => fetch(u, { headers: { accept: 'image/webp,image/*,*/*;q=0.8', 'accept-encoding': 'identity', ...(u.startsWith(base + '/') ? asker : {}) } }).catch(() => null);
    // An owner upload named by the site's own Squarespace address (https://<site>.squarespace.com/s/logo.svg, littleripper
    // 2026-11-10): fetched from there now, displayable files only, like a same-site file the capture missed below.
    if (OWNER_UPLOAD.test(abs)) {
      const live = await get(abs);
      const lct = live?.ok ? (live.headers.get('content-type') || '') : '';
      return /^(image|font|video)\//.test(lct) ? keep(abs, live) : (misses.push(abs), null);
    }
    let r = await get(abs);
    // Not in the capture: a same-site file (an owner upload such as /s/stamp.svg). Fetch it from the live site, but
    // only files a page displays (images, fonts, video, stylesheets); a linked document is not part of the look.
    const local = abs.slice(base.length);
    if ((!r || !r.ok) && sourceOrigin && !local.startsWith(`/${VARIANT}/`)) {
      const live = await get(sourceOrigin + local);
      const lct = live?.ok ? (live.headers.get('content-type') || '') : '';
      if (/^(image|font|video)\/|css/.test(lct)) r = live;
    }
    if (!r || !r.ok) { misses.push(local); return null; }
    return keep(abs, r);
  })());
  return memo.get(abs);
}
const OWNER_UPLOAD = /^https:\/\/(?!static|images|assets|www\.)[\w-]+\.squarespace\.com\/s\/[^?#]+\.(?:svg|png|jpe?g|gif|webp|avif|woff2?|ttf|otf|mp4|webm)(?:\?|$)/i;
async function keep(abs, r) {
  {
    const ct = (r.headers.get('content-type') || '').split(';')[0].trim();
    let buf = Buffer.from(await r.arrayBuffer());
    if (/css/.test(ct)) buf = Buffer.from(await localizeCss(buf.toString('utf8'), abs, '')); // stylesheets sit in a/ beside what they use
    // A heavy PNG picture is saved as WebP when no one could tell (other sites can send their originals; gap row 153).
    if (/png/.test(ct) || /\.png$/i.test(new URL(abs).pathname)) { const w = await lighterPng(buf).catch(() => null); if (w) return save(w, 'webp'); }
    const magic = buf.subarray(0, 4).toString('latin1');
    const ext = magic === 'wOF2' ? 'woff2' : magic === 'wOFF' ? 'woff' : EXT[ct] || (/\.(\w{2,5})$/.exec(new URL(abs).pathname) || [, 'bin'])[1].toLowerCase();
    return save(buf, ext);
  }
}
function save(buf, ext) {
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.' + ext;
  const p = path.join(assetDir, name);
  if (!fs.existsSync(p)) { fs.writeFileSync(p, buf); bytes += buf.length; }
  return name;
}

// A reference found in the page or a stylesheet -> its path relative to where it is used (pages: a/<file>; stylesheets,
// which live in a/: <file>). Relative paths let the same folder be served under a permanent copy ID, a friendly name,
// or any folder on a customer's own host. References outside the copy are left alone.
async function ref(u, from, pfx = 'a/') {
  if (!u || /^(data:|#|about:|javascript:|mailto:|tel:)/i.test(u.trim())) return u;
  let abs; try { abs = new URL(u.trim(), from).href; } catch { return u; }
  if (OWNER_UPLOAD.test(abs)) { const p = await asset(abs); return p ? pfx + p : u; }
  if (!abs.startsWith(base + '/')) return u;
  const hash = abs.includes('#') ? abs.slice(abs.indexOf('#')) : '';
  const p = await asset(abs);
  if (p) return pfx + p + hash;
  // Never leave the capture server's address in a copy: a file we couldn't get becomes an empty one (the element keeps
  // its size), and a site-relative link stays site-relative.
  return u.trim().startsWith(base) ? (/\.(css|js)$/i.test(new URL(abs).pathname) ? '' : 'data:,') : u;
}

// Files owner code loads itself (build.mjs ownerScriptKind): each address it names is the capture's copy
// (/frozen-opt/x/<host>/...), and becomes the exported file. A library loaded as a module brings the modules it imports
// in turn, named from its host's root ("/three@0.170.0/es2022/three.mjs" on esm.sh): those come too, each import then
// naming its file beside it. Any other file (a 3D model) is also written as a script holding its bytes (<file>.b64.js),
// which the owner's fetch reads (build.mjs OWNER_FETCH): a Preserve makes no connections.
// An address inside text that is itself inside a string (JSON a framework pushes as a string: \"/x/a.webp\") keeps the
// backslash before each of its quotes (flora.ai, 2026-12-14: the closing one was taken as part of the address and lost,
// and the script no longer parsed).
const OWNER_REF = ownerRef(VARIANT);
const modMemo = new Map();
const ownerFetched = {};
function remoteOf(local) { return 'https://' + local.slice(`/${VARIANT}/x/`.length); }
function localOf(remote) { const u = new URL(remote); return `/${VARIANT}/x/${u.host}${u.pathname}${u.search}`; }
async function ownerModule(local, seen = new Set()) {
  if (modMemo.has(local)) return modMemo.get(local);
  if (seen.has(local)) return null;
  seen.add(local);
  const r = await fetch(base + local).catch(() => null);
  if (!r || !r.ok) { misses.push(local); return null; }
  let t = await r.text();
  const specs = new Set([...t.matchAll(/(\bfrom|\bimport)(\s*\(?\s*)(['"])([^'"\n]+)\3/g)].map((m) => m[4]).filter((x) => /^(\/|\.\.?\/|https?:)/.test(x)));
  for (const sp of specs) {
    const dep = sp.startsWith(`/${VARIANT}/x/`) ? sp : localOf(new URL(sp, remoteOf(local)).href);
    const name = await ownerModule(dep, seen);
    if (name) t = t.replace(new RegExp(`(\\bfrom|\\bimport)(\\s*\\(?\\s*)(['"])${sp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\3`, 'g'), `$1$2$3./${name}$3`);
  }
  const buf = Buffer.from(t);
  const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.js';
  if (!fs.existsSync(path.join(assetDir, name))) { fs.writeFileSync(path.join(assetDir, name), buf); bytes += buf.length; }
  modMemo.set(local, name);
  return name;
}
async function ownerFiles(code) {
  const refs = new Set([...code.matchAll(OWNER_REF)].map((m) => m[2]));
  const to = {};
  for (const local of refs) {
    const r = await fetch(base + local, { method: 'HEAD' }).catch(() => null);
    const ct = (r?.headers.get('content-type') || '').split(';')[0].trim();
    let name = null, pre = 'a/';
    // A module's address must start with ./ ("a/x.js" alone reads as a package name to import()).
    if (/javascript|ecmascript/.test(ct) || /\.m?js(\?|$)/.test(local)) { name = await ownerModule(local); pre = './a/'; }
    else {
      name = await asset(base + local);
      if (name && !/^(image|font|video|audio)\//.test(ct) && !fs.existsSync(path.join(assetDir, name + '.b64.js'))) {
        const b64 = fs.readFileSync(path.join(assetDir, name)).toString('base64');
        fs.writeFileSync(path.join(assetDir, name + '.b64.js'), `__pvFile(${JSON.stringify('a/' + name)},${JSON.stringify(b64)});`);
        bytes += b64.length;
        ownerFetched['a/' + name] = ct || 'application/octet-stream';
      }
    }
    if (name) to[local] = pre + name;
  }
  return swapOwnerRefs(code, VARIANT, to);
}

// Pictures owner code names by putting a folder's address together with a file's (Strong Sites' picture sequence: the
// image host's folder, then "1792…/f020.webp", then "?format=1000w", gap row 123). No single address is in the code,
// so ownerFiles can't swap them; every saved picture under such a folder is exported instead, and IMG_MAP points a
// picture the code asks for at its exported file (a file the copy already swapped is found by its name).
let manifestUrls = null;
async function ownerPictures(code) {
  const dirs = [...new Set([...code.matchAll(new RegExp(`(\\\\?['"\`])(/${VARIANT}/x/[^'"\`\\s?#\\\\]+/)\\1`, 'g'))].map((m) => m[2]))];
  if (!dirs.length) return {};
  if (!manifestUrls) { try { manifestUrls = Object.entries(JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8'))).filter(([u, e]) => /^https?:/.test(u) && e && e.status === 200 && /^image\//.test(e.ct || '')).map(([u]) => u); } catch { manifestUrls = []; } }
  const out = {};
  for (const u of manifestUrls) {
    const local = localOf(u);
    if (!dirs.some((d) => local.startsWith(d)) || Object.keys(out).length >= 400) continue;
    const name = await asset(base + local);
    if (name) out[local] = 'a/' + name;
  }
  return out;
}

async function localizeCss(css, from, pfx = 'a/') {
  const refs = new Set(cssUrlRefs(css));
  for (const m of css.matchAll(/@import\s+(['"])([^'"]+)\1/g)) refs.add(m[2]);
  for (const r of refs) { const u = cssUnescape(r), p = await ref(u, from, pfx); if (p !== u) css = css.split(r).join(p); }
  return css;
}

// True when ref() found no saved file for an address that points into the capture.
const noFile = (r, u) => r === 'data:,' || (r === u && (u.trim().startsWith(`/${VARIANT}/`) || u.trim().startsWith(base)));
async function srcset(v, from) {
  const parts = [];
  for (const c of srcsetParts(v)) { const [u, ...d] = c.trim().split(/\s+/); if (u) parts.push([await ref(u, from), ...d].join(' ')); }
  return parts.join(', ');
}

// What a sign-up form in a frame asks for: its heading, its fields and its button, read from the frame when its page
// is there but unstyled; a frame we were stopped from seeing at all gets the usual sign-up shape (an email and a
// button) when its address says it is a form. With the page's font and primary button look. Null when it isn't a form.
async function formOutline(f, page, src, text) {
  const fr = await f.contentFrame().catch(() => null);
  let o = fr ? await fr.evaluate(() => {
    const vis = (e) => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && e.type !== 'hidden'; };
    const lab = (e) => {
      const l = (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) || e.closest('label');
      return ((l && l.innerText) || e.getAttribute('placeholder') || e.getAttribute('aria-label') || e.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    };
    const fields = [...document.querySelectorAll('input, select, textarea')].filter((e) => vis(e) && !/^(submit|button|image|reset)$/i.test(e.type))
      .slice(0, 8).map((e) => ({ kind: e.tagName === 'TEXTAREA' ? 'area' : e.type === 'checkbox' || e.type === 'radio' ? 'check' : 'text', label: lab(e), ph: e.getAttribute('placeholder') || '' }));
    const b = [...document.querySelectorAll('button, input[type=submit]')].find(vis);
    const h = [...document.querySelectorAll('h1, h2, h3, h4, legend')].find((e) => vis(e) && e.innerText.trim());
    return fields.length ? { title: h ? h.innerText.replace(/\s+/g, ' ').trim().slice(0, 80) : '', fields, button: b ? (b.innerText || b.value || '').trim().slice(0, 30) : '' } : null;
  }).catch(() => null) : null;
  if (!o && /form|signup|sign-up|subscribe|newsletter|mailchimp|list-manage|flodesk|convertkit|kit\.com|klaviyo|mailerlite|cobrand|typeform|jotform/i.test(src)) o = { title: '', fields: [{ kind: 'text', label: 'Email', ph: 'Email address' }], button: '' };
  if (!o) return null;
  o.button = o.button || 'Sign up';
  o.look = await page.evaluate(() => {
    const cs = (e) => e && getComputedStyle(e);
    const p = cs(document.querySelector('p')) || cs(document.body), btn = cs(document.querySelector('.sqs-button-element--primary, .ps-button-element--primary, button, .btn, [class*="button"]'));
    return { font: p.fontFamily, color: p.color, size: p.fontSize, bbg: btn ? btn.backgroundColor : p.color, bfg: btn ? btn.color : '#fff', bfont: btn ? btn.fontFamily : p.fontFamily, brad: btn ? btn.borderRadius : '0px' };
  }).catch(() => ({}));
  return o;
}
const escH = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// The stand-in itself: plain fields that can't be sent (clicking anything shows the replica note).
function formStandIn(s) {
  const o = s.form, L = o.look || {}, q = (v, d) => escH(v || d);
  const field = (x) => x.kind === 'check'
    ? `<div style="display:flex;gap:.5em;align-items:center"><span style="width:1em;height:1em;border:1px solid currentColor;flex:none"></span><span>${escH(x.label)}</span></div>`
    : `<div style="display:flex;flex-direction:column;gap:.35em;text-align:left">${x.label && x.label !== x.ph ? `<span style="font-size:.85em">${escH(x.label)}</span>` : ''}<span style="display:block;border:1px solid currentColor;opacity:.85;padding:.7em .8em;min-height:${x.kind === 'area' ? '5em' : '1.2em'};font-size:.9em;color:inherit"><span style="opacity:.55">${escH(x.ph)}</span></span></div>`;
  return `<div class="preserve-embed-form" data-preserve-replica="1" role="img" aria-label="Sign-up form" style="box-sizing:border-box;width:100%;max-width:${s.w}px;height:${s.h}px;margin:0 auto;overflow:hidden;display:flex;flex-direction:column;justify-content:center;gap:1em;padding:1.5em;cursor:pointer;font-family:${q(L.font, 'inherit')};color:${q(L.color, 'inherit')};font-size:${q(L.size, '16px')}">`
    + (o.title ? `<div style="font-size:1.3em;text-align:center">${escH(o.title)}</div>` : '')
    + o.fields.map(field).join('')
    + `<span style="display:block;align-self:center;padding:.8em 2em;background:${q(L.bbg, '#000')};color:${q(L.bfg, '#fff')};font-family:${q(L.bfont, 'inherit')};border-radius:${q(L.brad, '0')}">${escH(o.button)}</span></div>`;
}

// Third-party embeds (signup widgets, maps, feeds) would keep a hosted copy talking to outside servers. Photograph each
// one as it looks on the page and put the still image in its place; clicking it shows the replica notice.
async function embedStills(layout, pageUrl) {
  const browser = await launch();
  const ctx = await browser.newContext({ ...PROFILES[layout].context });
  const page = await ctx.newPage();
  await page.goto(pageUrl, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
  await sleep(1000);
  // First-screen images: which file the browser picked at this layout's width and pixel density, and which is biggest.
  const firstScreen = await page.evaluate(firstScreenImages);
  // (Those offered by sharpness: other platforms only, until a site check on Squarespace. PRESERVE_OFF=sharpnessSized)
  if (!otherPlatform() || ruleOff('sharpnessSized')) for (const f of firstScreen) f.x = 0;
  // The ones sized by the picture itself keep the note that sizes them (first-screen.mjs ownSizedPictures).
  if (!ruleOff('ownSizedPictures')) { const own = new Set(await page.evaluate(ownSizedPictures, firstScreen).catch(() => [])); for (const f of firstScreen) if (own.has(f.i)) f.own = true; }
  const out = [];
  out.firstScreen = firstScreen;
  // Frames our own scripts add while the page runs (the background video player, build.mjs BGVIDEO_SCRIPT) aren't in
  // the saved page: counting them put the n-th picture on the wrong frame (an 862px blank at the foot of chelsey arce).
  const frames = await page.$$('iframe:not([data-pv-runtime])');
  for (const f of frames) {
    const src = (await f.getAttribute('src')) || '';
    // Saved as real content during capture (frames.mjs): no picture needed.
    if (await f.getAttribute('data-preserve-frame')) { out.push(null); continue; }
    // A frame from another site: either its own address, or our capture's copy of it (/frozen-opt/x/<host>/...).
    let ext = false; try { const fu = new URL(src, pageUrl); ext = fu.origin !== base || fu.pathname.startsWith(`/${VARIANT}/x/`); } catch {}
    if (!ext) { out.push(null); continue; }
    // A music player is photographed from its own address: in our copy of its page its script stops half way, and Little
    // Amps' Spotify list was saved without its title, Save and play buttons (Shopify, 2026-12-30). Other platforms only,
    // until a site check on Squarespace. PRESERVE_OFF=playerOwnAddress
    const real = otherPlatform() && !ruleOff('playerOwnAddress') ? playerAddress(new URL(src, pageUrl).pathname + new URL(src, pageUrl).search, VARIANT) : null;
    if (real) { await f.evaluate((el, u) => { el.src = u; }, real).catch(() => {}); await sleep(1500); }
    await intoView(f); await sleep(4000);
    // Fixed headers and badges would otherwise land in the photo.
    await page.evaluate(() => { for (const el of document.querySelectorAll('body *')) if (getComputedStyle(el).position === 'fixed') el.style.visibility = 'hidden'; });
    const box = await f.boundingBox();
    // A bot check instead of the widget (our capture browser was stopped) is not what visitors saw: keep the box empty.
    const text = await (await f.contentFrame().catch(() => null))?.evaluate(() => document.body?.innerText || '').catch(() => '') || '';
    // A frame whose own stylesheets didn't load in our copy of it shows bare browser defaults (colorizemusic's sign-up
    // form, 2026-11-10): not what visitors saw either, so it gets the same empty box.
    const unstyled = await (await f.contentFrame().catch(() => null))?.evaluate(() => {
      const links = [...document.querySelectorAll('link[rel~="stylesheet"]')];
      const ok = (l) => { try { return !!l.sheet && l.sheet.cssRules.length > 0; } catch { return true; } };
      return links.length > 0 && !links.some(ok) && ![...document.querySelectorAll('style')].some((st) => (st.textContent || '').length > 200);
    }).catch(() => false);
    const blocked = unstyled || BOT_WORDS.test(text.slice(0, 2000));
    // The frame as the live page showed it, photographed at capture (embed-still.mjs liveShot).
    const kept = ruleOff('frameLiveShot') ? null : await f.getAttribute('data-pv-fshot'), keptAt = kept && path.join(siteDir, 'frame-shots', path.basename(kept));
    const fshot = keptAt && box && fs.existsSync(keptAt) ? fs.readFileSync(keptAt) : null;
    // A sign-up form we couldn't show as it looked: what it asks for, so the copy can draw a plain stand-in in the
    // page's own font and button colours at the same size (Jeremy's call for colorizemusic, 2026-11-13).
    // A YouTube or Vimeo player that says it will not play here (its owner lets it play on the site's own address
    // only; wepropel.org's film, 2026-12-22): the same words would greet every visitor of the copy.
    // The words are the player's that the copy starts over the saved frame once it is in view (build.mjs EMBED_SCRIPT).
    const played = await (await (await f.evaluateHandle((el) => el.closest('[data-pv-embed]')?.querySelector('iframe[data-pv-runtime]') || null).catch(() => null))?.asElement()?.contentFrame().catch(() => null))?.evaluate(() => document.body?.innerText || '').catch(() => '') || '';
    const refused = !ruleOff('embedRefused') && playerRefuses(`${text.slice(0, 2000)} ${played.slice(0, 2000)}`);
    // A frame laid over its box (the providers' own embed code: a box kept in shape by padding, the frame absolute
    // inside it). What stands in for it lies over the box the same way; in the flow it made the box twice as tall.
    const fill = box && !ruleOff('embedFill') ? await f.evaluate(fillsItsBox).catch(() => false) : false;
    if (process.env.PV_DEBUG_EMB) console.log("emb frame", src.slice(0, 90), JSON.stringify(text.slice(0, 120)), JSON.stringify(played.slice(0, 120)), { refused, fill, blocked });
    const form = blocked && box && !fshot ? await formOutline(f, page, src, text) : null;
    if (form) { out.push({ src, file: null, form, w: Math.round(box.width), h: Math.round(box.height) }); continue; }
    let shot = !blocked && box && box.width > 2 && box.height > 2 ? await f.screenshot({ timeout: 15000 }).catch(() => null) : null;
    if (fshot) {
      const cf = await f.contentFrame().catch(() => null), now = await cf?.evaluate(frameWords).catch(() => '') || '', lost = await cf?.evaluate(sheetsLost).catch(() => 1) ?? 1;
      let was = ''; try { was = JSON.parse(fs.readFileSync(keptAt + '.json', 'utf8')).words; } catch {}
      const c0 = shot && (await sharp(shot).greyscale().stats()).channels[0];
      if (!shot || lost || c0.max - c0.min < 12 || otherWords(now, was)) shot = fshot;
    }
    // A widget that didn't draw (bot checks often stop it in our capture browser) keeps its space as an empty box.
    const st = shot && (await sharp(shot).greyscale().stats()).channels[0];
    // A YouTube or Vimeo block whose player didn't draw (black, empty, or stopped by a bot check): the provider's own
    // still with our play button (gap row 130).
    // A Wistia frame's photo here is of our server's answer, not of the film (Jane Street's hero showed the copy's own
    // page shrunk into it, 2026-12-25): Wistia's own still is used whenever there is one. PRESERVE_OFF=embedWistiaFrame
    const own = box ? await f.evaluate((el) => el.closest('[data-pv-embed]')?.getAttribute('data-pv-embed') || '').catch(() => '') : '';
    const wistia = !ruleOff('embedWistiaFrame') && /"p":"wistia"/.test(own);
    const emb = (blocked || refused || wistia || blankShot(st)) && box ? own : '';
    const pst = emb ? await providerStill(ctx.request, emb, box.width, box.height, { play: !refused && !(wistia && /"m":1/.test(emb)), ...(refused && sourceOrigin ? { referer: `${sourceOrigin}/` } : {}) }) : null;
    // A still that takes the place of a frame held out of the flow stays where the frame was too: Jane Street's hero
    // film frame is placed 822 px in from its holder's edge by the site's own rule for the frame, and its still,
    // put in the flow, lay over the headline at the holder's left edge (held-back sites, 2026-12-26). Other
    // platforms only. PRESERVE_OFF=stillOutOfFlow
    const pinStill = box && !fill && otherPlatform() && !ruleOff('stillOutOfFlow') ? await f.evaluate(heldOutOfFlow).catch(() => null) : null;
    if (pst) {
      const name = crypto.createHash('sha1').update(pst).digest('hex').slice(0, 12) + '.webp';
      fs.writeFileSync(path.join(assetDir, name), pst); bytes += pst.length;
      out.push({ src, file: `a/${name}`, w: Math.round(box.width), h: Math.round(box.height), provider: true, ...(fill ? { fill } : {}), ...(refused ? { refused } : {}), ...(pinStill ? { pin: pinStill } : {}) }); continue;
    }
    // A frame held out of the flow that drew nothing: its empty box stays out of the flow (embed-still.mjs heldOutOfFlow).
    const pin = (!shot || refused || st.max - st.min < 12) && box && !fill && !ruleOff('blankOutOfFlow') ? await f.evaluate(heldOutOfFlow).catch(() => null) : null;
    if (!shot || refused || st.max - st.min < 12) { out.push({ src, file: null, w: Math.round(box?.width || 0), h: Math.round(box?.height || 0), ...(fill ? { fill } : {}), ...(refused ? { refused } : {}), ...(pin ? { pin } : {}) }); continue; }
    const buf = await sharp(shot).webp({ quality: 80 }).toBuffer();
    const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.webp';
    fs.writeFileSync(path.join(assetDir, name), buf); bytes += buf.length;
    out.push({ src, file: `a/${name}`, w: Math.round(box.width), h: Math.round(box.height), ...(fill ? { fill } : {}), ...(pinStill ? { pin: pinStill } : {}) });
  }
  await browser.close();
  return out;
}
const stills = [];
let videoCount = 0, placeholdersShown = 0;
const firstScreenBytes = {};

// A byte budget for the first screen. Each first-screen image is also written as AVIF (about 30% smaller than WebP);
// the WebP stays as the fallback for the few browsers that can't show AVIF. When the first screen is still over budget,
// the largest images get top priority and the rest wait their turn, so the screen looks complete sooner.
const FIRST_SCREEN_BUDGET = { desktop: 600e3, mobile: 300e3 };
async function firstScreenBudget($, layout) {
  const imgs = $('img[data-pv-fs]').toArray();
  let total = 0, avif = 0;
  const sized = [];
  for (const el of imgs) {
    const src = $(el).attr('src') || '';
    const area = +$(el).attr('data-pv-fs') || 0;
    $(el).removeAttr('data-pv-fs');
    if (!/^a\/[\w.-]+\.webp$/.test(src)) continue;
    const webp = fs.readFileSync(path.join(outRoot, site, src));
    let size = webp.length;
    try {
      // Animated pictures stay WebP: AVIF here keeps no motion and writes every frame one under another as one tall
      // picture, which showed as all of the frames stacked (potted plant's animated letters, 2026-11-10).
      if (((await sharp(webp).metadata()).pages || 1) > 1) throw new Error('animated');
      // A picture that keeps its note and its one listed file (sized by itself, see below) is shown from that list,
      // not from src: it stays as it is, and its preload line still names the file it shows.
      if ($(el).attr('srcset')) throw new Error('listed');
      const out = await sharp(webp).avif({ quality: 60, effort: 3 }).toBuffer();
      if (out.length < webp.length * 0.9) {
        const name = crypto.createHash('sha1').update(out).digest('hex').slice(0, 12) + '.avif';
        if (!fs.existsSync(path.join(assetDir, name))) { fs.writeFileSync(path.join(assetDir, name), out); bytes += out.length; }
        $(el).attr('src', `a/${name}`).attr('onerror', `this.onerror=null;this.src='${src}'`);
        $(`link[rel=preload][as=image][href="${src}"]`).attr('href', `a/${name}`).attr('type', 'image/avif');
        size = out.length; avif++;
      }
    } catch {}
    total += size;
    sized.push({ el, area });
  }
  const over = total > FIRST_SCREEN_BUDGET[layout];
  if (over && sized.length > 3) {
    sized.sort((a, b) => b.area - a.area);
    sized.forEach((x, i) => $(x.el).attr('fetchpriority', i < 3 ? 'high' : 'low'));
  }
  return { images: sized.length, avif, kb: Math.round(total / 1024), budgetKb: FIRST_SCREEN_BUDGET[layout] / 1e3, over };
}
// Videos start once the page has loaded: those on the first screen right away (after their poster), the rest when the
// visitor scrolls near them. A video the browser can't autoplay stays on its poster, as it would on the live site.
const MEDIA_SCRIPT = `<script id="preserve-media">(function(){
var vs=[].slice.call(document.querySelectorAll('video[data-pv-defer]'));
// Some players lay a still over the video and hide it once the video plays (Squarespace's own script did that); hide
// any image covering the video when it really starts, so the still never sits on top of a playing video.
function cover(v){var r=v.getBoundingClientRect(),c=v.parentElement;for(var i=0;i<4&&c&&c.parentElement;i++)c=c.parentElement;if(!c||!r.width)return;[].forEach.call(c.querySelectorAll('img'),function(im){var b=im.getBoundingClientRect(),w=Math.min(b.right,r.right)-Math.max(b.left,r.left),h=Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top);if(w>0&&h>0&&w*h>=0.8*r.width*r.height&&!im.contains(v))im.style.visibility='hidden'})}
function go(v){if(v.__pv)return;v.__pv=1;v.addEventListener('playing',function(){cover(v)},{once:true});[].forEach.call(v.querySelectorAll('source[data-pv-src]'),function(s){s.src=s.getAttribute('data-pv-src');s.removeAttribute('data-pv-src')});v.preload='auto';v.load();if(v.hasAttribute('autoplay')){var p=v.play();if(p&&p.catch)p.catch(function(){})}}
function start(){var io='IntersectionObserver' in window?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){io.unobserve(e.target);go(e.target)}})},{rootMargin:'50% 0px'}):null;vs.forEach(function(v){io?io.observe(v):go(v)})}
function later(){setTimeout(start,0)}
if(document.readyState==='complete')later();else addEventListener('load',later);
})();</script>`;

// Fonts the copy took from Google Fonts (google-fonts.py) ship with their licenses: the OFL asks that its text and each
// font's copyright line go along with the fonts. One text file beside the assets, linked from each page's head.
let licenseFile = null;
const gf = path.join(siteDir, 'fonts-google.json');
const licenses = fs.existsSync(gf) ? JSON.parse(fs.readFileSync(gf, 'utf8')).licenses || {} : {};
if (Object.keys(licenses).length) {
  const text = 'Fonts in this copy, from Google Fonts (https://fonts.google.com), and their licenses.\n\n' +
    Object.entries(licenses).sort().map(([family, l]) => `${'='.repeat(78)}\n${family}\n${'='.repeat(78)}\n\n${l.text.trim()}\n`).join('\n');
  const buf = Buffer.from(text);
  licenseFile = 'fonts-license-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.txt';
  fs.writeFileSync(path.join(assetDir, licenseFile), buf);
}

// For the review's Fonts step (google-fonts.py record, capture.mjs fontSamples): each font's picture from the live
// site, and the lookalike files for fonts kept on the designer's word. Both ship unused by the pages; the viewer swaps
// a lookalike in when the person chooses it. fonts-review.json maps them to their names in a/ for the quality check.
const fontReview = { samples: {}, alts: {} };
const capInfo = fs.existsSync(path.join(siteDir, 'capture-info.json')) ? JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-info.json'), 'utf8')) : {};
for (const [fam, s] of Object.entries(capInfo.fontSamples || {})) {
  const src = path.join(siteDir, 'font-samples', s.file);
  if (!fs.existsSync(src)) continue;
  const buf = fs.readFileSync(src);
  const name = 'fs-' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.png';
  fs.writeFileSync(path.join(assetDir, name), buf);
  fontReview.samples[fam] = { file: name, text: s.text, block: s.block };
  // "The quick brown fox" in the same font (capture.mjs foxPicture), for a like-for-like comparison with the lookalike.
  const fox = s.fox && path.join(siteDir, 'font-samples', s.fox);
  if (fox && fs.existsSync(fox)) {
    const fb = fs.readFileSync(fox);
    const fn = 'fs-' + crypto.createHash('sha1').update(fb).digest('hex').slice(0, 12) + '.png';
    fs.writeFileSync(path.join(assetDir, fn), fb);
    Object.assign(fontReview.samples[fam], { fox: fn, weight: s.weight, style: s.style, caps: !!s.caps });
  }
}
for (const r of (fs.existsSync(gf) ? JSON.parse(fs.readFileSync(gf, 'utf8')).record || [] : [])) {
  const src = r.alt && path.join(siteDir, 'fonts-google', r.alt.file);
  if (!src || !fs.existsSync(src)) continue;
  // "alt-": kept when own-css.mjs clears out font files the pages don't use.
  fs.copyFileSync(src, path.join(assetDir, 'alt-' + r.alt.file));
  fontReview.alts[`${r.family}|${r.weight}|${r.style}`] = { ...r.alt, file: 'alt-' + r.alt.file };
}
fs.writeFileSync(path.join(siteDir, 'fonts-review.json'), JSON.stringify(fontReview, null, 1));

const lottieMemo = new Map();
function lottieFile(c) {
  if (!lottieMemo.has(c.src)) lottieMemo.set(c.src, (async () => {
    // By now the address may already name the file's copy beside the page (a/…): every saved address in the page is
    // rewritten on the way. Pictures an animation names beside itself can only be found from the saved address.
    const get = async (u) => { const r = await fetch(u, { headers: { 'accept-encoding': 'identity' } }).catch(() => null); return r && r.ok ? Buffer.from(await r.arrayBuffer()) : null; };
    const saved = c.src.startsWith(`/${VARIANT}/`), beside = /^a\/[\w.-]+$/.test(c.src) && fs.existsSync(path.join(assetDir, c.src.slice(2)));
    const buf = saved ? await get(base + c.src) : beside ? fs.readFileSync(path.join(assetDir, c.src.slice(2))) : null; if (!buf) return null;
    const data = await animationData(buf, async (rel) => (saved ? get(new URL(rel, base + c.src).href) : null));
    if (!data) return null;
    const text = JSON.stringify(data), id = crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
    const player = 'lottie-player-5.js';
    if (!fs.existsSync(path.join(assetDir, player))) { const src = playerSource(); fs.writeFileSync(path.join(assetDir, player), src); bytes += src.length; }
    if (!fs.existsSync(path.join(assetDir, id + '.lottie.js'))) { fs.writeFileSync(path.join(assetDir, id + '.lottie.js'), `__pvLottie(${JSON.stringify(id)},${text});`); bytes += text.length; }
    return { id, f: `a/${id}.lottie.js`, p: `a/${player}` };
  })());
  return lottieMemo.get(c.src).then((k) => (k ? { ...k, loop: c.loop === 0 ? 0 : 1, dir: c.dir === -1 ? -1 : 1, ...(c.dur > 0 ? { dur: +c.dur } : {}) } : null));
}

for (const layout of ['desktop', 'mobile']) {
  const pageUrl = `${base}/${VARIANT}/${layout}.html`;
  const $ = cheerio.load(fs.readFileSync(path.join(siteDir, 'variants', VARIANT, `${layout}.html`), 'utf8'));
  const shots = await embedStills(layout, pageUrl);
  // Each first-screen image gets the exact file the browser chose, loads eagerly, and the biggest one is preloaded at
  // top priority. Without this, "sizes=auto" and lazy loading made the hero wait for every stylesheet on a real CDN.
  const imgs = $('img').toArray();
  $('link[rel=preload][as=image]').remove();
  $('img[fetchpriority]').removeAttr('fetchpriority');
  const fs0 = shots.firstScreen.filter((f) => imgs[f.i] && $(imgs[f.i]).attr('src') === f.src);
  const hero = fs0.slice().sort((a, b) => b.area - a.area)[0];
  for (const f of fs0) {
    const el = $(imgs[f.i]);
    el.attr('src', `${base}${f.current}`).removeAttr('srcset').attr('loading', 'eager').removeAttr('decoding').attr('data-pv-fs', String(Math.round(f.area)));
    // A picture sized by itself keeps its note, with the one file listed at the width the page gave for it: the
    // browser then counts it as wide as the note says, as on the live page, at any window width.
    if (f.own && f.w) el.attr('srcset', `${base}${f.current} ${f.w}w`); else if (f.own && f.x) el.attr('srcset', `${base}${f.current} ${f.x}x`).removeAttr('sizes'); else el.removeAttr('sizes');
    if (f === hero) el.attr('fetchpriority', 'high');
  }
  if (hero) $('head').prepend(`<link rel="preload" as="image" fetchpriority="high" href="${base}${hero.current}">`);
  // Full stylesheets load after the first screen at low priority (the first screen's rules are already inlined),
  // so they don't compete with the hero image for bandwidth.
  // Only the ones our first-screen step set to load late (atf.mjs: they carry its onload). A stylesheet the site itself
  // only fetched ahead, and that was still not applied to the page when it was saved, is one the live page never wore:
  // a chat add-on fetched its own stylesheet that way for use inside its own box, and applied to the whole page here
  // its width steps for ".container" made every column of a restaurant chain's home page 160px narrower than live at
  // the width it was saved at (custom-built sites, 2026-12-25). Those are taken out. PRESERVE_OFF=preloadNotApplied
  // applies them all, as before.
  lateStyles($, !ruleOff('preloadNotApplied'));
  $('iframe').each((i, el) => {
    const s = shots[i]; if (!s) return;
    stills.push({ layout, src: s.src.slice(0, 80), replaced: !!s.file, ...(s.provider ? { provider: true } : {}) });
    if (!s.file && s.form && s.h) return $(el).replaceWith(formStandIn(s));
    // A player that refuses to play anywhere but on the site's own address is not started in the copy: its still stays.
    if (s.refused) $(el).closest('[data-pv-embed]').removeAttr('data-pv-embed').removeAttr('data-pv-embed-auto');
    $(el).replaceWith(stillHtml(s));
  });
  // Squarespace native video (video blocks and section backgrounds). Its player needs Squarespace's scripts, so the
  // copy's <video> was left empty. Point it at the files video.mjs saved (WebM first, then MP4, poster = first frame)
  // and follow the block's own settings (autoplay, loop, muted, controls). Background videos without a <video> get one.
  const vidW = layout === 'mobile' ? 640 : 1280;
  let videosWired = 0, players = 0;
  for (const el of $('[data-config-video], [data-config-native-video], [data-config-video-background]').toArray()) {
    const cfg = Object.values(el.attribs).find((v) => v.includes('alexandriaUrl')) || '';
    const m = /"alexandriaUrl"\s*:\s*"([^"]+?)\{variant\}"/.exec(cfg.replace(/&quot;/g, '"'));
    if (!m) continue;
    let vb = m[1].replace(/^https?:\/\//, `/${VARIANT}/x/`);
    if (!vb.startsWith('/')) continue;
    const file = (ext) => `${base}${vb}preserve-${vidW}.${ext}`;
    let set = {}; try { set = JSON.parse(($(el).attr('data-config-settings') || '{}').replace(/&quot;/g, '"')); } catch {}
    const background = !$(el).attr('data-config-video') || /background/i.test($(el).attr('class') || '');
    let v = $(el).find('video').first();
    if (!v.length) { $(el).append('<video></video>'); v = $(el).find('video').last(); v.attr('style', 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover'); }
    v.empty().removeAttr('src');
    v.attr('playsinline', '').attr('webkit-playsinline', '').attr('preload', 'metadata').attr('poster', file('jpg'));
    // Squarespace leaves autoPlay and loop out of a block's settings when they are off. A block that doesn't autoplay
    // waits on its poster and plays with sound when clicked (video.mjs watchVideos saved its sound track); our player
    // script (PLAYER_SCRIPT) drives the block's own player markup, so it looks and works as on the live page.
    const auto = background || set.autoPlay === true, loop = background || set.loop === true;
    if (auto) v.attr('autoplay', ''); else v.removeAttr('autoplay');
    if (loop) v.attr('loop', ''); else v.removeAttr('loop');
    if (auto || set.muted === true) v.attr('muted', ''); else v.removeAttr('muted');
    const player = !background && !auto && $(el).find('.plyr').length > 0;
    if (player) { v.attr('data-pv-player', set.controls === 'none' ? 'bare' : ''); players++; }
    else if (!background && set.controls && set.controls !== 'none') v.attr('controls', '');
    // First screen goes first: the files are attached only after the page has loaded (preserve-media below), so a
    // video never competes with first-screen images. The poster (first frame) shows until then.
    v.attr('preload', 'none').attr('data-pv-defer', '');
    v.append(`<source data-pv-src="${file('webm')}" type="video/webm"><source data-pv-src="${file('mp4')}" type="video/mp4">`);
    $(el).find('.video-player__error').attr('style', 'display:none');
    $(el).find('.plyr').removeClass('plyr--error');
    videosWired++;
  }
  // A silent film a Mux player starts by itself (video.mjs findMuxFilms): the files saved from its stream take the
  // player's place, as a plain film that starts, loops and stays silent as the player's preview does. Without them
  // (a signed stream, one the converter could not read) the player stays the still below. Harvey's previews were
  // stills (custom-built sites, round 4, 2026-12-23).
  if (!ruleOff('muxFilms')) {
    let saved = null;
    const has = (u) => { if (!saved) { try { saved = new Set(Object.entries(JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8'))).filter(([, e]) => e && e.status === 200 && e.type === 'video-file').map(([k]) => k)); } catch { saved = new Set(); } } return saved.has(u); };
    for (const el of $(MUX_SEL).toArray()) {
      const id = $(el).attr('playback-id') || '', mb = muxBase(id);
      if (!findMuxFilms($.html(el)).length || !has(videoUrl(mb, vidW, 'mp4'))) continue;
      const vb = mb.replace(/^https?:\/\//, `/${VARIANT}/x/`), file = (ext) => `${base}${vb}preserve-${vidW}.${ext}`;
      $(el).replaceWith(`<video autoplay muted${$(el).is('[loop]') ? ' loop' : ''} playsinline webkit-playsinline preload="none" data-pv-defer poster="${file('jpg')}" style="display:block;width:100%;height:100%;object-fit:cover"><source data-pv-src="${file('webm')}" type="video/webm"><source data-pv-src="${file('mp4')}" type="video/mp4"></video>`);
      videosWired++; stills.push({ layout, src: 'mux film', replaced: true });
    }
  }
  // Web-component widgets photographed during capture (see capture.mjs shadowStills): the picture takes their place.
  for (const el of $('[data-preserve-still]').toArray()) {
    const f = path.join(siteDir, 'stills', $(el).attr('data-preserve-still'));
    if (!fs.existsSync(f)) { $(el).removeAttr('data-preserve-still'); continue; }
    const img = sharp(fs.readFileSync(f)); const meta = await img.metadata();
    const dpr = layout === 'mobile' ? 3 : 1;
    const buf = await img.webp({ quality: 82 }).toBuffer();
    const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.webp';
    if (!fs.existsSync(path.join(assetDir, name))) { fs.writeFileSync(path.join(assetDir, name), buf); bytes += buf.length; }
    const w = Math.round(meta.width / dpr), h = Math.round(meta.height / dpr);
    // The room it kept above and below itself (capture.mjs, stillRoom). One shown inside its own box needs none.
    const room = $(el).is('[data-preserve-pin-still]') ? null : /^(-?[\d.]+) (-?[\d.]+)$/.exec($(el).attr('data-pv-still-room') || '');
    $(el).removeAttr('data-pv-still-room');
    // (And the side of its holder it stood at: stillSide.)
    const side = $(el).is('[data-preserve-pin-still]') ? null : /^([lr]) (\d+)$/.exec($(el).attr('data-pv-still-side') || ''), mL = side?.[1] === 'l' ? `${side[2]}px` : 'auto', mR = side?.[1] === 'r' ? `${side[2]}px` : 'auto';
    $(el).removeAttr('data-pv-still-side');
    const pic = `<img src="a/${name}" alt="" decoding="async" class="preserve-embed-still" style="display:block;width:100%;max-width:${w}px;height:auto;aspect-ratio:${w}/${h};cursor:pointer;margin:${side ? `${room ? room[1] : 0}px ${mR} ${room ? room[2] : 0}px ${mL}` : room ? `${room[1]}px auto ${room[2]}px` : '0 auto'}" data-preserve-replica="1">`;
    // A block a refinement's AI pick asked to show as a picture (pins.mjs markPinStills) keeps its own box, so it stays
    // where the layout puts it and pins, tour stops and credits still find it; only what's inside is replaced.
    if ($(el).is('[data-preserve-pin-still]')) { $(el).removeAttr('data-preserve-still').removeAttr('data-preserve-pin-still').empty().append(pic); stills.push({ layout, src: 'pinned block', replaced: true }); continue; }
    // A component whose own content is the site's page links (a menu) is noted on the picture that takes its place,
    // for the check: a picture of a menu opens nothing, reacts to nothing and does not reflow, and a copy with its
    // menu saved that way was passed as ready (Cranks and Coffee, Shopify working set, 2026-12-22).
    const links = pageLinksIn($, el);
    const noted = links >= 3 ? pic.replace('<img ', `<img data-pv-still-links="${links}" `) : pic;
    $(el).replaceWith(noted);
    stills.push({ layout, src: 'web component', replaced: true, ...(links >= 3 ? { links } : {}) });
  }
  // A box filmed during capture because no recorder could replay what it plays (box-films.mjs): the film of one
  // round lies over the box and plays on; what was inside keeps its room but is not shown.
  let boxFilmed = false;
  for (const el of $('[data-preserve-boxfilm]').toArray()) {
    const film = $(el).attr('data-preserve-boxfilm'), stat = $(el).attr('data-preserve-boxpos') === 'static', srcs = [];
    $(el).removeAttr('data-preserve-boxfilm').removeAttr('data-preserve-boxpos');
    const put = (ff) => { const fb = fs.readFileSync(ff), fn = crypto.createHash('sha1').update(fb).digest('hex').slice(0, 12) + path.extname(ff); if (!fs.existsSync(path.join(assetDir, fn))) { fs.writeFileSync(path.join(assetDir, fn), fb); bytes += fb.length; } return fn; };
    for (const [ext, type] of [['webm', 'video/webm'], ['mp4', 'video/mp4']]) { const ff = path.join(siteDir, 'stills', film.replace(/\.webm$/, '.' + ext)); if (fs.existsSync(ff)) srcs.push(`<source src="a/${put(ff)}" type="${type}">`); }
    const still = path.join(siteDir, 'stills', film.replace(/\.webm$/, '.jpg'));
    if (!srcs.length) continue;
    for (const c of $(el).children().toArray()) $(c).attr('style', (($(c).attr('style') || '').replace(/;?\s*$/, ';')).replace(/^;$/, '') + 'visibility:hidden!important');
    if (stat) $(el).attr('style', (($(el).attr('style') || '').replace(/;?\s*$/, ';')).replace(/^;$/, '') + 'position:relative');
    $(el).attr('data-pv-boxfilm', '1').append(`<video autoplay muted loop playsinline preload="metadata"${fs.existsSync(still) ? ` poster="a/${put(still)}"` : ''} style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;pointer-events:none" data-pv-canvas="1" data-pv-film="1">${srcs.join('')}</video>`);
    stills.push({ layout, src: 'box film', replaced: true });
    boxFilmed = true;
  }
  // Canvas drawings photographed during capture (capture.mjs canvasStills): a picture with the canvas's own place and
  // size (its style and classes carried over), so a section background effect shows as it looked.
  for (const el of $('canvas[data-preserve-canvas]').toArray()) {
    const f = path.join(siteDir, 'stills', $(el).attr('data-preserve-canvas'));
    if (!fs.existsSync(f)) { $(el).removeAttr('data-preserve-canvas'); continue; }
    const buf = await sharp(fs.readFileSync(f)).webp({ quality: 82, alphaQuality: 90 }).toBuffer();
    const name = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '.webp';
    if (!fs.existsSync(path.join(assetDir, name))) { fs.writeFileSync(path.join(assetDir, name), buf); bytes += buf.length; }
    const style = ($(el).attr('style') || '').replace(/display\s*:\s*none;?/g, '');
    const cls = $(el).attr('class');
    const follow = $(el).attr('data-preserve-follow'), liquid = $(el).attr('data-preserve-liquid');
    const fx = $(el).attr('data-preserve-fx');
    const ptr = $(el).attr('data-pv-pointer');
    const fill = canvasStillFill(style, $(el).attr('data-preserve-cbox'), ptr);
    // A drawing that kept moving by itself comes with a short film of itself (capture.mjs canvasFilms): the film plays
    // round in the picture's place, the picture showing until it has loaded.
    const film = $(el).attr('data-preserve-film'), srcs = [];
    if (film) for (const [ext, type] of [['webm', 'video/webm'], ['mp4', 'video/mp4']]) {
      const ff = path.join(siteDir, 'stills', film.replace(/\.webm$/, '.' + ext)); if (!fs.existsSync(ff)) continue;
      const fb = fs.readFileSync(ff), fn = crypto.createHash('sha1').update(fb).digest('hex').slice(0, 12) + '.' + ext;
      if (!fs.existsSync(path.join(assetDir, fn))) { fs.writeFileSync(path.join(assetDir, fn), fb); bytes += fb.length; }
      srcs.push(`<source src="a/${fn}" type="${type}">`);
    }
    if (srcs.length) {
      // A film of a see-through drawing is solid where the drawing was clear: it is trimmed to the part that was ever
      // drawn on (capture.mjs canvasFilms notes the clear edges), so what the page shows around it is seen again.
      const fc = ($(el).attr('data-preserve-film-clip') || '').split(' ').map(Number), trim = fc.length === 4 && fc.every((n) => n >= 0 && n < 100) && fc.some(Boolean) ? `;clip-path:inset(${fc.map((n) => n + '%').join(' ')})` : '';
      // A film that plays as the page is scrolled (capture.mjs scrollFilms) is not started: the copy's own script
      // shows the picture for the place the page is at (build.mjs SFILM_SCRIPT).
      const sf = $(el).attr('data-preserve-sfilm');
      if (sf) { $(el).replaceWith(`<video muted playsinline preload="auto" poster="a/${name}"${cls ? ` class="${cls}"` : ''} style="${style}${fill};object-fit:fill;pointer-events:none" data-pv-canvas="1" data-pv-sfilm="${sf.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${srcs.join('')}</video>`); stills.push({ layout, src: 'canvas scroll film', replaced: true }); continue; }
      $(el).replaceWith(`<video autoplay muted loop playsinline preload="metadata" poster="a/${name}"${cls ? ` class="${cls}"` : ''} style="${style}${fill};object-fit:fill;pointer-events:none${trim}" data-pv-canvas="1" data-pv-film="1">${srcs.join('')}</video>`);
      stills.push({ layout, src: 'canvas film', replaced: true });
      continue;
    }
    $(el).replaceWith(`<img src="a/${name}" alt="" decoding="async" loading="lazy"${cls ? ` class="${cls}"` : ''} style="${style}${fill};object-fit:fill;pointer-events:none" data-pv-canvas="1"${fx ? ` data-pv-fx="${fx.replace(/[^a-z-]/g, '')}"` : ''}${follow ? ` data-pv-follow="${follow.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : ''}${liquid ? ` data-pv-liquid="${liquid.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : ''}${ptr ? ` data-pv-pointer="${ptr.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : ''}>`);
    stills.push({ layout, src: 'canvas', replaced: true });
  }
  // Safety net for loader placeholders saved with no src (capture.mjs loads them first; this catches what it missed):
  // show the captured picture the data-src points at, and drop the hidden look the loader gives unloaded images.
  for (const el of $('img:not([src]):not([srcset])').toArray()) {
    for (const a of ['data-src', 'data-image']) {
      const v = $(el).attr(a); if (!v) continue;
      const r = await ref(v, pageUrl); if (r === v) continue;
      const st = ($(el).attr('style') || '').replace(/(^|;)\s*(opacity\s*:\s*0(\.0+)?|visibility\s*:\s*hidden)\s*(!important)?\s*(?=;|$)/gi, '$1');
      $(el).attr('src', r).attr('data-load', 'true').attr('style', st);
      placeholdersShown++; break;
    }
  }
  $('meta[property^="og:"], meta[name^="twitter:"], meta[itemprop]').remove();
  // A picture whose own address we have no file for is shown from the file that was on screen (shown-picture.mjs).
  const saved = async (u) => !noFile(await ref(u, pageUrl), u);
  // Other platforms only for now. PRESERVE_OFF=sizesAhead
  if (otherPlatform() && !ruleOff('sizesAhead')) await sizesAhead($('[srcset], [imagesrcset]').toArray().flatMap((e) => [$(e).attr('srcset'), $(e).attr('imagesrcset')].filter(Boolean)), (u) => ref(u, pageUrl));
  // Which sizes the capture fetched itself (see sizesWithFiles). Other platforms. PRESERVE_OFF=trueSizes
  let held = null;
  if (otherPlatform() && !ruleOff('trueSizes')) try {
    const m = JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8')), bare = (x) => x.replace(/^https?:/, '');
    const got = new Set(Object.entries(m).filter(([, e]) => e && (!e.status || e.status === 200)).map(([x]) => bare(x)));
    held = (u) => got.has(bare(webAddress(u, VARIANT, sourceOrigin)));
  } catch {}
  await useShownPictures($, saved);
  for (const el of $('*').toArray()) {
    for (const [a, v] of Object.entries(el.attribs || {})) {
      if (a === 'srcset' || a === 'imagesrcset') { const r = await srcset(await sizesWithFiles(v, saved, held), pageUrl); if (r) $(el).attr(a, r); else $(el).removeAttr(a); }
      else if (a === 'style' && v.includes('url(')) $(el).attr(a, await localizeCss(v, pageUrl));
      else if (a === 'src' && el.tagName === 'iframe') continue; // frames are photographed above, never saved as files
      else if (a === 'src' || a === 'poster' || a === 'data-pv-src' || /^data-pv-(tp|cc)src-\d+$/.test(a) || ((a === 'href' || a === 'xlink:href') && (el.tagName === 'link' || el.tagName === 'use' || el.tagName === 'image'))) $(el).attr(a, await ref(v, pageUrl));
      else if (a === 'data-pv-lottie') continue; // ours: the animation's file, taken up below (lottieFile)
      // Leftover pointers for Squarespace's loaders (data-src, data-image...) do nothing without its scripts.
      // (An attribute that holds settings beside an address keeps the settings. PRESERVE_OFF=dataAttrKeepRest)
      else if (/^data-/.test(a) && v.includes(`/${VARIANT}/x/`)) $(el).attr(a, withoutAddresses(v, `/${VARIANT}/x/`, !ruleOff('dataAttrKeepRest')));
    }
  }
  for (const el of $('style').toArray()) $(el).text(await localizeCss($(el).text(), pageUrl));
  // Sizes of a picture that hold it lying on its side are left out of its list (shown-picture.mjs dropSidewaysSizes).
  // PRESERVE_OFF=sidewaysSizes
  let sidewaysSizes = 0;
  if (!ruleOff('sidewaysSizes')) {
    const shapes = new Map();
    const shape = async (u) => {
      if (!/^a\/[\w.-]+\.(jpe?g|tiff?|webp|avif|heic)$/i.test(u || '')) return null;
      if (!shapes.has(u)) shapes.set(u, await sharp(path.join(outRoot, site, u)).metadata().then((m) => { const noted = m.orientation >= 5 && m.orientation <= 8; return m.width && m.height ? { w: noted ? m.height : m.width, h: noted ? m.width : m.height, noted } : null; }).catch(() => null));
      return shapes.get(u);
    };
    sidewaysSizes = await dropSidewaysSizes($, shape).catch(() => 0);
    if (sidewaysSizes) console.log(`${layout}: ${sidewaysSizes} size(s) of pictures lying on their side left out`);
  }
  // Frames saved as real content during capture (frames.mjs): the saved document in place of the widget's address.
  let framesSaved = 0;
  const frameAsset = (name, file) => {
    if (!fs.existsSync(file)) return null;
    if (!fs.existsSync(path.join(assetDir, name))) { fs.copyFileSync(file, path.join(assetDir, name)); bytes += fs.statSync(file).size; }
    return `a/${name}`;
  };
  for (const el of $('iframe[data-preserve-frame]').toArray()) {
    const d = frameDoc(siteDir, $(el).attr('data-preserve-frame'), frameAsset);
    if (!d) { $(el).removeAttr('data-preserve-frame'); continue; }
    $(el).removeAttr('src').removeAttr('allow').attr('srcdoc', d.doc).attr('sandbox', 'allow-scripts');
    if (d.autosize) $(el).attr('data-pv-autosize', '');
    stills.push({ layout, src: 'saved frame', replaced: true, views: d.views });
    framesSaved++;
  }
  if (framesSaved) $('body').append(FRAMES_SCRIPT);
  firstScreenBytes[layout] = await firstScreenBudget($, layout);
  for (const el of $('noscript').toArray()) {
    let t = $(el).html() || '';
    for (const m of t.matchAll(/href="([^"]+)"/g)) t = t.replace(m[1], await ref(m[1].replace(/&amp;/g, '&'), pageUrl));
    $(el).html(t);
  }
  // Switch layout when the width given doesn't match: on load (a frame or window the edge guessed wrong) and on resize.
  // The width is the layout width (clientWidth), not innerWidth, and a switch back within 5 s is refused: see
  // widthScript in build.mjs (a phone zoomed out by an over-wide element flipped layouts forever). Never inside a frame:
  // the embed code picks the layout there.
  $('#preserve-width').text(`(function(){if(window.top!==window)return;var m=${layout === 'mobile'},t;function c(){if((Math.min(document.documentElement.clientWidth||innerWidth,screen.width||1e9)<${BREAKPOINT})===m)return;var k='pv-switch',last=0;try{last=+sessionStorage.getItem(k)||0;sessionStorage.setItem(k,String(Date.now()))}catch(e){var n=/pv-switch:(\\d+)/.exec(window.name);last=n?+n[1]:0;window.name='pv-switch:'+Date.now()}if(Date.now()-last<5000)return;location.replace((m?'desktop':'mobile')+location.search+location.hash)}c();addEventListener('resize',function(){clearTimeout(t);t=setTimeout(c,250)})})();`);
  $('body').append(HEADER_SCRIPT);
  if (videosWired) $('body').append(MEDIA_SCRIPT);
  if (boxFilmed) $('body').append(BOX_FILM_FIT);
  if (players) $('body').append(PLAYER_SCRIPT);
  videoCount += videosWired;
  if (licenseFile) $('head').append(`<link rel="license" href="a/${licenseFile}">`);
  // A sealed page (policy.mjs) can't draw an icon from an SVG file, not even its own: each <use> of a sprite file points
  // at the symbol in the page instead, with the file's symbols put in the page once (unless the page has them already).
  const sprites = new Set();
  for (const el of $('use').toArray()) for (const a of ['href', 'xlink:href']) {
    const m = /^a\/([\w.-]+\.svg)#(.+)$/.exec($(el).attr(a) || '');
    if (!m) continue;
    if (!$(`[id="${m[2]}"]`).length && !sprites.has(m[1]) && fs.existsSync(path.join(assetDir, m[1]))) {
      sprites.add(m[1]);
      const $s = cheerio.load(fs.readFileSync(path.join(assetDir, m[1]), 'utf8'), { xmlMode: true });
      $('body').prepend(`<svg class="preserve-sprite" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">${$s('svg').first().html() || ''}</svg>`);
    }
    $(el).attr(a, '#' + m[2]);
  }
  for (const el of $('script[data-pv-owner]').toArray()) { const t = $(el).html() || ''; if (OWNER_REF.test(t)) { OWNER_REF.lastIndex = 0; $(el).html(await ownerFiles(t)); } OWNER_REF.lastIndex = 0; }
  if (Object.keys(ownerFetched).length) $('#preserve-fetch').before(`<script id="preserve-files">window.__pvFiles=${JSON.stringify(ownerFetched)}</script>`);
  const pics = await ownerPictures($('script[data-pv-owner]').toArray().map((el) => $(el).html() || '').join('\n'));
  if (Object.keys(pics).length) $('head').prepend(IMG_MAP(pics));
  // Drawings an animation player keeps redrawing (lottie.mjs): each one's data file becomes a script beside the page,
  // with the player; a box whose file is not in the capture or is not an animation stays the still it was.
  for (const el of $('[data-pv-lottie]').toArray()) {
    let c = null; try { c = JSON.parse($(el).attr('data-pv-lottie')); } catch {}
    const kept = c && typeof c.src === 'string' ? await lottieFile(c).catch(() => null) : null;
    if (kept) $(el).attr('data-pv-lottie', JSON.stringify(kept)); else $(el).removeAttr('data-pv-lottie');
  }
  if (!$('[data-pv-lottie]').length) $('#preserve-lottie').remove();
  fs.writeFileSync(path.join(outRoot, site, `${layout}.html`), $.html());
}

const left = [...new Set([...fs.readFileSync(path.join(outRoot, site, 'desktop.html'), 'utf8').matchAll(new RegExp(`/${VARIANT}/x/[^"'\\s)<>]{0,120}`, 'g'))].map((m) => m[0]))];
srv.server.close();
console.log(JSON.stringify({ site, videosWired: videoCount, placeholdersShown, firstScreenBytes, fontLicense: licenseFile, files: fs.readdirSync(assetDir).length, MB: +(bytes / 1e6).toFixed(1), stills, misses: [...new Set(misses)].slice(0, 30), leftoverLocalRefs: left.slice(0, 10) }, null, 1));
process.exit(0);
