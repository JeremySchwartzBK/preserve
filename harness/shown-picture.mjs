// Pictures whose plain address we have no file for. The browser draws a picture from its list of sizes (srcset) and
// never asks for the plain address (src), so the capture holds the size that was on screen and nothing else. Left as
// it was, the copy pointed at files it doesn't have and the picture came out empty: Element Matcha's first Instagram
// picture (first Shopify round, 2026-12-09). Used by export-static.mjs.
//
// `saved(address)` answers whether the capture holds a file for an address.

// A list of sizes taken apart the way a browser does it: an address runs to the next space, then its size runs to the
// next comma. Splitting on "comma, space" missed lists written with no space after the comma, which is how Shopify's
// stock theme writes its collection and product cards ("...&width=165 165w,//host/...&width=330 330w"): only the first
// address was pointed at its saved file and nine pictures on Blank Wardrobe came out empty (measuring batch a).
export function srcsetParts(v) {
  const s = String(v || ''), out = []; let i = 0;
  while (i < s.length) {
    while (i < s.length && /[\s,]/.test(s[i])) i++;
    if (i >= s.length) break;
    let j = i; while (j < s.length && !/\s/.test(s[j])) j++;
    let url = s.slice(i, j), size = '';
    if (/,+$/.test(url)) url = url.replace(/,+$/, '');
    else { let k = j; while (k < s.length && s[k] !== ',') k++; size = s.slice(j, k).trim(); j = k; }
    if (url) out.push(size ? `${url} ${size}` : url);
    i = j + 1;
  }
  return out;
}

// A list of sizes with the ones we have no file for left out ('' when none is left).
// Of the rest, the capture server answers a size it never fetched with the largest one it holds of the same picture. Under
// that size's number the browser takes the file for bigger or smaller than it is, and a picture as wide as its own
// measure draws at the wrong width: Letao's phone photos, 1445 px wide and listed as 2134, shrank to three quarters on
// another screen than ours (Shopify working set, 2027-01-02). `held(address)` says whether the capture fetched that very
// size; where it did for any, the borrowed ones are left out and the browser picks among the true ones.
export async function sizesWithFiles(srcset, saved, held = null) {
  const keep = [];
  for (const c of srcsetParts(srcset)) { const u = c.trim().split(/\s+/)[0]; if (u && await saved(u)) keep.push(c.trim()); }
  const own = held ? keep.filter((c) => held(c.split(/\s+/)[0])) : [];
  return (own.length ? own : keep).join(', ');
}
// The address on the web of one written in the capture ("/frozen-opt/x/<host>/<path>", or a path of the site's own).
export const webAddress = (u, variant, origin) => { const s = String(u), x = `/${variant}/x/`; try { return s.startsWith(x) ? 'https://' + s.slice(x.length) : new URL(s, origin || undefined).href; } catch { return s; } };

// Every size the page lists, asked for a few at a time before the page is gone through one address after the other.
// Dorina's page lists 3,700 sizes of 370 photos on the store's own address; one by one they took longer than the export
// has (Shopify working set, 2027-01-01). get(address) keeps its answer, so the walk that follows finds each one ready.
// Six at once, as a browser asks one host. Returns how many there were.
export async function sizesAhead(srcsets, get, atOnce = 6) {
  const list = [...new Set(srcsets.flatMap((v) => srcsetParts(v).map((c) => c.trim().split(/\s+/)[0])).filter(Boolean))];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(atOnce, list.length) }, async () => { while (i < list.length) { const u = list[i++]; try { await get(u); } catch { /* the walk meets it again and says so */ } } }));
  return list.length;
}

// Each picture marked with what was on screen at capture (data-preserve-current) is shown from that file when its
// own address has none. Returns how many were changed.
export async function useShownPictures($, saved) {
  let n = 0;
  for (const el of $('img[data-preserve-current][src]').toArray()) {
    const cur = $(el).attr('data-preserve-current'), src = $(el).attr('src');
    if (!cur || cur === src || await saved(src) || !(await saved(cur))) continue;
    $(el).attr('src', cur); n++;
  }
  return n;
}

// Sizes of a picture that lie on their side are left out of its list. A photo straight from a phone carries a note
// that says which way up it goes; Webflow's smaller versions of such an upload lose the note and are not turned, so
// they hold the same picture lying on its side. On the live page the full file, already fetched for a background
// further up, was the one drawn (a browser prefers a larger size it already holds), and the photo stood upright; the
// copy, read in one go from a nearer place, drew the small one, on its side (outdoorstoreborn.de, Webflow clean test,
// 2026-12-26). The plain address (the upload itself) says which way is up: a size whose shape is the plain file's
// turned a quarter, where either carries such a note, goes. `shape(address)` answers { w, h } as drawn (the note
// applied) and `noted` (it carries a quarter-turn note), or null. Returns how many sizes were left out.
export const lyingOnItsSide = (a, b) => {
  if (!a || !b || !(a.noted || b.noted) || !(a.w > 0 && a.h > 0 && b.w > 0 && b.h > 0)) return false;
  const ra = a.w / a.h, rb = b.w / b.h;
  return Math.abs(ra - 1) > 0.08 && Math.abs(ra * rb - 1) < 0.04;
};
export async function dropSidewaysSizes($, shape) {
  let n = 0;
  for (const el of $('img[srcset][src]').toArray()) {
    const parts = srcsetParts($(el).attr('srcset')); if (!parts.length) continue;
    const own = await shape($(el).attr('src')); if (!own) continue;
    const keep = [];
    for (const c of parts) { const u = c.trim().split(/\s+/)[0]; if (u && u !== $(el).attr('src') && lyingOnItsSide(own, await shape(u))) continue; keep.push(c.trim()); }
    if (keep.length === parts.length) continue;
    n += parts.length - keep.length;
    if (keep.length) $(el).attr('srcset', keep.join(', ')); else $(el).removeAttr('srcset').removeAttr('sizes');
  }
  return n;
}

// How many different pages of the site the links inside a part lead to (noted on the picture that takes the place
// of a photographed component: export-static.mjs).
export function pageLinksIn($, el) { return new Set($(el).find('a[href]').toArray().map((a) => $(a).attr('href')).filter((h) => /^\/(?!\/)./.test(h || ''))).size; }
