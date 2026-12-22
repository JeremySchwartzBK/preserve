// The still for a YouTube or Vimeo video block whose player didn't draw in our browser (gap row 130: Rightway's came
// out black, CAOA's as an empty box). The provider's own still for the video, cut to the block's shape, with a plain
// play button of our own drawing so it still reads as a video; a click starts the real player (build.mjs EMBED_SCRIPT).
import sharp from 'sharp';

// embed: the block's data-pv-embed ({p, id, h?}); request: a Playwright APIRequestContext (it goes through the same
// network settings as the browser); w, h: the block's size. Returns a webp buffer, or null when there is no still.
export async function providerStill(request, embed, w, h) {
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
    } else if (v.p === 'vimeo') {
      const r = await request.get(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(`https://vimeo.com/${v.id}${v.h ? `/${v.h}` : ''}`)}&width=1920`, { timeout: 20000 });
      const u = r.ok() ? (await r.json()).thumbnail_url : null;
      if (u) { const q = await request.get(u, { timeout: 20000 }); if (q.ok()) body = await q.body(); }
    }
  } catch { return null; }
  if (!body) return null;
  w = Math.round(w); h = Math.round(h);
  const d = Math.round(Math.max(36, Math.min(96, Math.min(w, h) * 0.16)));
  const play = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g transform="translate(${w / 2 - d * 0.75} ${h / 2 - d / 2})"><rect width="${d * 1.5}" height="${d}" rx="${d * 0.22}" fill="#000" fill-opacity="0.62"/><path d="M${d * 0.6} ${d * 0.28}v${d * 0.44}l${d * 0.4} -${d * 0.22}z" fill="#fff"/></g></svg>`);
  try {
    return await sharp(body).resize(w, h, { fit: 'cover' }).composite([{ input: play }]).webp({ quality: 80 }).toBuffer();
  } catch { return null; }
}

// A frame shot that shows nothing: one flat colour, or near-black (a player that never drew its picture; Rightway's
// black box had a few light pixels from a spinner, mean 0.6 of 255).
export const blankShot = (st) => !st || st.max - st.min < 12 || st.mean < 12 || (st.mean < 24 && st.stdev < 16);

// In the page, on a frame: is it laid over a box that gets its height from padding (the usual way to keep a video's
// shape: padding-top 56.25% and the frame absolute at 100% of it)? Then where it lies in that box. A picture put in
// the page's flow in the frame's place stood under the padding and the box came out twice as tall (Diane Hill's film,
// 2026-12-22); the picture is laid over the box as the frame was (stillPlace).
export function overBox(el) {
  const c = getComputedStyle(el), p = el.offsetParent; if (c.position !== 'absolute' || !p || p === document.body) return null;
  const pc = getComputedStyle(p), pad = parseFloat(pc.paddingTop) + parseFloat(pc.paddingBottom), pr = p.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (pad < 40 || pr.width < 2 || pr.height < 2 || r.width < pr.width * 0.9 || r.height < pr.height * 0.9 || r.height > pr.height * 1.1) return null;
  const pct = (v) => (Math.abs(v - 100) < 0.5 ? 100 : +v.toFixed(2));  // (the box's own height is rounded to whole px)
  return { t: Math.round(r.top - pr.top - p.clientTop), l: Math.round(r.left - pr.left - p.clientLeft), wp: pct(r.width / p.clientWidth * 100), hp: pct(r.height / p.clientHeight * 100) };
}
// The size and place of the still picture that stands in for a frame, as inline style.
export const stillPlace = (s) => (s.over
  ? `position:absolute;top:${s.over.t}px;left:${s.over.l}px;width:${s.over.wp}%;height:${s.over.hp}%;object-fit:cover`
  : `width:100%;max-width:${s.w}px;height:auto;aspect-ratio:${s.w}/${s.h}`);
