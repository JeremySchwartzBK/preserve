// The still for a YouTube or Vimeo video block whose player didn't draw in our browser (gap row 130: Rightway's came
// out black, CAOA's as an empty box). The provider's own still for the video, cut to the block's shape, with a plain
// play button of our own drawing so it still reads as a video; a click starts the real player (build.mjs EMBED_SCRIPT).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

// embed: the block's data-pv-embed ({p, id, h?}); request: a Playwright APIRequestContext (it goes through the same
// network settings as the browser); w, h: the block's size. Returns a webp buffer, or null when there is no still.
// play: false leaves the play button out (a film that cannot be started in the copy, export-static.mjs).
// referer: the address of the page the film is on. Vimeo names no still for a film its owner lets play on that
// address only, unless asked on the page's behalf, as the page's own player is.
export async function providerStill(request, embed, w, h, { play: withPlay = true, referer = '' } = {}) {
  let v; try { v = typeof embed === 'string' ? JSON.parse(embed) : embed; } catch { return null; }
  if (!v || !v.id || !(w > 2 && h > 2)) return null;
  let body = null;
  try {
    if (v.p === 'youtube') {
      for (const n of ['maxresdefault', 'sddefault', 'hqdefault']) {
        // A missing size comes back as a small grey picture with a 404.
        const r = await request.get(`https://i.ytimg.com/vi/${v.id}/${n}.jpg`, { timeout: 20000 });
        if (r.ok()) { body = await r.body(); break; }
      }
    } else if (v.p === 'wistia') {
      // Wistia's own still for the film, named by its public oEmbed answer.
      const r = await request.get(`https://fast.wistia.com/oembed?url=${encodeURIComponent(`https://fast.wistia.net/embed/iframe/${v.id}`)}&width=1920`, { timeout: 20000 });
      const u = r.ok() ? (await r.json()).thumbnail_url : null;
      if (u) { const q = await request.get(u, { timeout: 20000 }); if (q.ok()) body = await q.body(); }
    } else if (v.p === 'vimeo') {
      const r = await request.get(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(`https://vimeo.com/${v.id}${v.h ? `/${v.h}` : ''}`)}&width=1920`, { timeout: 20000, ...(referer ? { headers: { referer } } : {}) });
      const u = r.ok() ? (await r.json()).thumbnail_url : null;
      if (u) { const q = await request.get(u, { timeout: 20000 }); if (q.ok()) body = await q.body(); }
    }
  } catch { return null; }
  if (!body) return null;
  w = Math.round(w); h = Math.round(h);
  const d = Math.round(Math.max(36, Math.min(96, Math.min(w, h) * 0.16)));
  const play = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g transform="translate(${w / 2 - d * 0.75} ${h / 2 - d / 2})"><rect width="${d * 1.5}" height="${d}" rx="${d * 0.22}" fill="#000" fill-opacity="0.62"/><path d="M${d * 0.6} ${d * 0.28}v${d * 0.44}l${d * 0.4} -${d * 0.22}z" fill="#fff"/></g></svg>`);
  try {
    const pic = sharp(body).resize(w, h, { fit: 'cover' });
    return await (withPlay ? pic.composite([{ input: play }]) : pic).webp({ quality: 80 }).toBuffer();
  } catch { return null; }
}

// A frame shot that shows nothing: one flat colour, or near-black (a player that never drew its picture; Rightway's
// black box had a few light pixels from a spinner, mean 0.6 of 255).
export const blankShot = (st) => !st || st.max - st.min < 12 || st.mean < 12 || (st.mean < 24 && st.stdev < 16);

// A YouTube or Vimeo player that says it will not play here: its owner lets it play on the site's own address only,
// or took it down. Every visitor of the copy would be greeted by the same words (wepropel.org's film, 2026-12-22).
export const playerRefuses = (text) => /because of its privacy settings|cannot be played here|video unavailable|playback on other websites has been disabled|this video is (?:private|unavailable)/i.test(String(text || ''));

// In the page: is this frame laid over its box? The providers' own embed code keeps a box in shape with padding and
// lays the frame over it; what stands in for the frame has to lie over the box the same way, or the box grows by it.
export function fillsItsBox(el) {
  // The box has to be what the frame is placed against, or a still placed the same way would land elsewhere.
  const p = el.parentElement; if (!p || getComputedStyle(el).position !== 'absolute' || getComputedStyle(p).position === 'static') return false;
  const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
  return Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2 && Math.abs(a.top - b.top) < 2 && Math.abs(a.left - b.left) < 2;
}

// In the page: a frame held out of the page's flow (pinned to the window, or placed by itself) and where. The empty
// box that stands in for one that drew nothing has to stay out of the flow too: put in the flow, a donate button
// pinned to the window's edge left an empty band 121 px tall under the footer (wepropel.org, Dec 23). A frame laid
// over its box is fillsItsBox's.
export function heldOutOfFlow(el) {
  const pos = getComputedStyle(el).position; if (pos !== 'fixed' && pos !== 'absolute') return null;
  const r = el.getBoundingClientRect(), o = pos === 'absolute' && el.offsetParent ? el.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
  return { pos, l: Math.round(r.left - o.left), t: Math.round(r.top - o.top) };
}

// What a frame is replaced with in the copy: its still (s.file), or an empty box of its size, in the flow or over its
// box as the frame was (s.fill). A film that cannot be started in the copy (s.refused) does not look pressable.
export function stillHtml(s) {
  const over = 'position:absolute;left:0;top:0;width:100%;height:100%';
  if (!s.file && s.h && s.pin && !s.fill) return `<div class="preserve-embed-blank" style="position:${s.pin.pos};left:${s.pin.l}px;top:${s.pin.t}px;width:${s.w}px;height:${s.h}px;pointer-events:none"></div>`;
  if (!s.file) return s.h ? `<div class="preserve-embed-blank" style="${s.fill ? over : `width:100%;max-width:${s.w}px;height:${s.h}px`}"></div>` : '';
  const place = s.fill ? `${over};object-fit:cover` : s.pin ? `position:${s.pin.pos};left:${s.pin.l}px;top:${s.pin.t}px;width:${s.w}px;height:${s.h}px;object-fit:cover` : `width:100%;max-width:${s.w}px;height:auto;aspect-ratio:${s.w}/${s.h}`;
  return `<img src="${s.file}" alt="" loading="lazy" decoding="async" class="preserve-embed-still" style="display:block;${place}${s.refused ? '' : ';cursor:pointer'}" data-preserve-replica="1"${s.refused ? ' data-pv-film=""' : ''}>`;
}

// A frame whose content cannot be saved as a page (it draws or plays) becomes a still, photographed from our own copy of
// the frame. Where that copy lacks some of the frame's files, the photo is not what visitors saw: a music player whose
// stylesheets sat at its host's own "/assets/" stood there as a bare list under "your browser isn't supported"
// (2027-01-01). So the capture takes a photo of the frame on the live page too, with the words it showed, and the export
// uses that one where its own frame lost a stylesheet, was stopped, drew nothing, or shows other words.
// PRESERVE_OFF=frameLiveShot
export const BOT_WORDS = /verifying (?:you are human|your browser)|checking your browser|security checkpoint|are you (?:a )?(?:robot|human)|just a moment\.\.\.|captcha/i;
export const frameWords = () => { const t = []; if (document.body) { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (e && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) && e.checkVisibility({ visibilityProperty: true })) t.push(w.currentNode.data); } } return t.join(' ').replace(/\s+/g, ' ').trim().slice(0, 4000); };
// (The browser keeps an empty stylesheet for a file that never came.)
export const sheetsLost = () => [...document.querySelectorAll('link[rel~="stylesheet"]')].filter((l) => { if (l.disabled) return false; if (!l.sheet) return true; try { return !l.sheet.cssRules.length; } catch { return false; } }).length;
// Other words: fewer than seven in ten of either side's are the other's too (a clock or a counter ticking is the same).
export function otherWords(a, b) {
  const set = (t) => new Set(String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []), A = set(a), B = set(b);
  if (A.size < 4 && B.size < 4) return false;
  const both = [...A].filter((x) => B.has(x)).length;
  return both < 0.7 * Math.max(A.size, B.size);
}
export async function liveShot(page, el, file) {
  const f = await el.contentFrame(), words = f ? await f.evaluate(frameWords).catch(() => '') : '';
  if (!f || BOT_WORDS.test(words.slice(0, 2000)) || await f.evaluate(sheetsLost).catch(() => 1)) return null;
  // What is pinned over the page (a header, a chat button) is out of the photo, and back as it was after it.
  await el.evaluate((e) => { window.__pvPin = []; for (const x of document.querySelectorAll('body *')) if (!x.contains(e) && /^(fixed|sticky)$/.test(getComputedStyle(x).position)) { window.__pvPin.push([x, x.getAttribute('style')]); x.style.setProperty('visibility', 'hidden', 'important'); } });
  const shot = await el.screenshot({ timeout: 15000 }).catch(() => null);
  await el.evaluate(() => { for (const [x, s] of window.__pvPin || []) if (s == null) x.removeAttribute('style'); else x.setAttribute('style', s); delete window.__pvPin; }).catch(() => {});
  if (!shot) return null;
  const st = (await sharp(shot).greyscale().stats()).channels[0]; if (st.max - st.min < 12) return null;
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, shot); fs.writeFileSync(file + '.json', JSON.stringify({ words }));
  return path.basename(file);
}
// A music player's own frame (Spotify, SoundCloud), which the copy keeps as a picture of itself; also where our
// capture's copy of the frame's page stands under our own address (/frozen-opt/x/<host>/...).
export const MUSIC_PLAYER = /^(?:https?:\/\/[^/]+\/[\w-]+\/x\/|https?:\/\/)(?:open\.spotify\.com\/embed|w\.soundcloud\.com\/player)/i;
// The player's own address for such a path in our copy; null for anything else.
export function playerAddress(path, variant) {
  const at = `/${variant}/x/`; if (!path.startsWith(at)) return null;
  const u = `https://${path.slice(at.length)}`; return MUSIC_PLAYER.test(u) ? u : null;
}
