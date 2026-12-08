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
