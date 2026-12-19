// Which pictures stand on the first screen of a saved page, and the exact file the browser would pick for each at this
// layout's width and pixel density (export-static.mjs gives each that file, loads it eagerly and preloads the biggest).
// Runs in the page.
export const firstScreenImages = () => [...document.images].map((img, i) => {
    const r = img.getBoundingClientRect();
    const vis = r.width > 1 && r.height > 1 && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0;
    if (!vis || !img.currentSrc) return null;
    // Smallest srcset candidate that covers the displayed size at this pixel density (cropped images need more width).
    const need = r.width * Math.min(devicePixelRatio, 2) * Math.max(1, (img.naturalWidth / img.naturalHeight) / (r.width / r.height) || 1);
    const cands = (img.getAttribute('srcset') || '').split(/,\s+|(?<=\s\d+(?:\.\d+)?[wx]),(?=\S)/).map((c) => c.trim().split(/\s+/)).filter((c) => /w$/.test(c[1] || '')).map((c) => ({ u: c[0], w: parseInt(c[1]) })).sort((a, b) => a.w - b.w);
    const pick = cands.find((c) => c.w >= need) || cands.at(-1);
    const cur = new URL(pick ? pick.u : img.currentSrc, location.href);
    // A picture written into the page itself (data:, blob:) is no file: it keeps its address and is never the one
    // preloaded. Its address used to be cut down to "image/svg+xml,..." and joined to the capture's own server, and
    // the check held the copy for that leftover address (spot check 4; still there after the first fix, 2026-12-19).
    if (!/^https?:$/.test(cur.protocol)) return null;
    return { i, src: img.getAttribute('src'), current: cur.pathname + cur.search, need: Math.round(need), area: Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight) };
  }).filter(Boolean);
