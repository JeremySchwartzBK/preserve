// A heavy PNG picture re-saved as WebP when no one could tell the difference. Squarespace serves its pictures resized
// and in WebP already; other sites can send the original PNG, and a copy of Lantern Analytics carried 7.1 MB of them
// for 2.6 MB after converting, with no visible change (gap row 153). Each candidate is compared with the original, pixel
// for pixel, and kept only when it is a lot smaller and as good as identical (PSNR 40 dB or more, colour as it shows
// over its transparency, and the transparency itself). Animated PNGs and huge ones stay as they are.
import sharp from 'sharp';

export const PNG_MIN_BYTES = 150e3;

export async function lighterPng(buf) {
  if (buf.length < PNG_MIN_BYTES || buf.subarray(1, 4).toString('latin1') !== 'PNG') return null;
  let m; try { m = await sharp(buf, { animated: true }).metadata(); } catch { return null; }
  if ((m.pages || 1) > 1 || !m.width || !m.height || m.width * m.height > 40e6) return null;
  const orig = await sharp(buf).ensureAlpha().raw().toBuffer();
  const psnr = async (out) => {
    const back = await sharp(out).ensureAlpha().raw().toBuffer();
    if (back.length !== orig.length) return 0;
    // As it shows: colour weighted by how solid it is, so the colour under a fully clear pixel (which WebP drops) is not counted.
    let se = 0;
    for (let i = 0; i < orig.length; i += 4) {
      const ao = orig[i + 3], ab = back[i + 3];
      for (let c = 0; c < 3; c++) { const d = (orig[i + c] * ao - back[i + c] * ab) / 255; se += d * d; }
      se += (ao - ab) ** 2;
    }
    return se ? 10 * Math.log10((255 * 255 * orig.length) / se) : Infinity;
  };
  let best = null;
  // Photos and textures shrink most with lossy WebP; flat graphics and text keep their edges best near-lossless.
  for (const opts of [{ quality: 90, alphaQuality: 100, effort: 4 }, { nearLossless: true, quality: 60, effort: 4 }]) {
    const out = await sharp(buf).webp(opts).toBuffer();
    if (out.length > buf.length * 0.7 || (best && out.length >= best.length)) continue;
    if ((await psnr(out)) >= 40) best = out;
  }
  return best;
}
