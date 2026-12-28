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
    // Offered by sharpness instead ("logo_200.png 1x, logo_600.png 3x"): the sharpness the page gave the file in use.
    const x = pick ? 0 : (img.getAttribute('srcset') || '').split(/,\s+|(?<=\s\d+(?:\.\d+)?[wx]),(?=\S)/).map((c) => c.trim().split(/\s+/)).filter((c) => /^[\d.]+x$/.test(c[1] || '') && new URL(c[0], location.href).href === cur.href).map((c) => parseFloat(c[1]))[0] || 0;
    return { i, src: img.getAttribute('src'), current: cur.pathname + cur.search, w: pick ? pick.w : 0, x, need: Math.round(need), area: Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight) };
  }).filter(Boolean);

// Which of those pictures take their size on the page from the picture itself. A picture offered in several widths
// with a note of how wide it is shown ("sizes") counts, to the browser, as being as wide as that note says, whatever
// file is picked. Where the page's rules leave the width to the picture, the note is what sizes it: a theme's hero
// photo, "90vw" wide by its note, stood 324 px wide in a 360 px window. Given one file and no note, as the export
// gives first-screen pictures, the same photo is as wide as its file (720 px, held to the 366 px its box allows) and
// ran past the right edge of the copy's phone page (DLG International Trading, Shopify held-back stores, 2026-12-22).
// Found by trying it: a new picture like it with the picked file alone, no list and no note, stands in its place
// for a moment (a new one, because the browser can keep counting the picture itself at its old width when only its
// attributes change), and a picture whose twin has another box is one of these. The picture is put back. Takes
// firstScreenImages' list, returns the places (i) of those pictures. Runs in the page.
// The same for a picture offered by sharpness: a file marked 3x counts as a third as wide as it is. Occam's logo, 200 px
// wide on a phone from a 600 px file, filled its 250 px box in the copy (Shopify, 2026-12-27).
export const ownSizedPictures = async (list) => {
  const imgs = [...document.images], out = [];
  const turn = () => new Promise((r) => { const t = setTimeout(r, 300); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
  for (const f of list) {
    const e = imgs[f.i]; if (!e || !(f.w || (f.x && f.x !== 1)) || !e.parentNode) continue;
    const ss = e.getAttribute('srcset'), sz = e.getAttribute('sizes');
    if (!ss || (f.w && (!sz || /^\s*auto\b/i.test(sz)))) continue;
    const box = (x) => { const r = x.getBoundingClientRect(); return [r.width, r.height]; };
    // Made new, attribute by attribute: a browser's own copy of a picture keeps the width the note gave it.
    const a = box(e), twin = document.createElement('img');
    for (const at of e.attributes) if (!/^(srcset|sizes|loading|src)$/.test(at.name)) twin.setAttribute(at.name, at.value);
    twin.setAttribute('src', f.current);
    e.replaceWith(twin);
    try { await twin.decode(); } catch {} await turn();
    const b = box(twin);
    twin.replaceWith(e); await turn();
    if (Math.abs(a[0] - b[0]) > 1 || Math.abs(a[1] - b[1]) > 1) out.push(f.i);
  }
  return out;
};
