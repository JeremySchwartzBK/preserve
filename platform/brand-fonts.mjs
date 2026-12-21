// Brand fonts (schema-brand-fonts.sql): turns the studio's heading and body font choices into what the viewer serves
// (worker brandFontCss). Free fonts and substitutes come from Google Fonts; a font from the studio's own site is
// fetched from the address the brand reader found, on the studio's word that it may use it; both are kept in R2 at
// platform/bf/<hash>.<ext> and served from our own address, so no visitor's browser asks Google or the studio's site.
// An Adobe font is served by the studio's own kit (the runner adds it to the kit; Adobe names it in its stylesheet).
import crypto from 'node:crypto';
import { refuseAddress } from './address-guard.mjs';

export const BRAND_FAMILY = { heading: 'Preserve Brand Heading', body: 'Preserve Brand Body' };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX = 3e6;

// The file's own first bytes say what it is; anything else is not kept.
export function fontFormat(buf) {
  const head = buf.subarray(0, 4).toString('latin1');
  if (head === 'wOF2') return 'woff2';
  if (head === 'wOFF') return 'woff';
  if (head === 'OTTO') return 'otf';
  if (head === 'true' || buf.readUInt32BE(0) === 0x00010000) return 'ttf';
  return null;
}

// Follows up to three redirects, checking every address it is sent to (a public page can point at a private one).
async function get(url, f, guard) {
  for (let i = 0; i < 4; i++) {
    const why = await guard(url);
    if (why) throw new Error(`refused: ${why}`);
    const res = await f(url, { redirect: 'manual', headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(20e3) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = new URL(res.headers.get('location'), url).href; continue; }
    if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX) throw new Error('file too large');
    return buf;
  }
  throw new Error('too many redirects');
}

// Google's stylesheet for a family, latin faces only: the usual weights with italic, else fewer (Google refuses the
// whole ask when one weight is missing).
export function latinFaces(css) {
  const out = [];
  for (const m of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*{([^}]*)}/g)) {
    if (m[1] !== 'latin') continue;
    const src = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(m[2])?.[1];
    const weight = /font-weight:\s*([\d ]+);/.exec(m[2])?.[1]?.trim();
    const style = /font-style:\s*(\w+);/.exec(m[2])?.[1];
    if (src && weight && style) out.push({ url: src, weight, style });
  }
  return out;
}
async function googleFaces(family, f) {
  const fam = encodeURIComponent(family).replace(/%20/g, '+');
  for (const axes of [':ital,wght@0,400;0,500;0,600;0,700;1,400', ':wght@400;700', '']) {
    const res = await f(`https://fonts.googleapis.com/css2?family=${fam}${axes}&display=swap`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20e3) });
    if (!res.ok) continue;
    const faces = latinFaces(await res.text());
    if (faces.length) return faces;
  }
  throw new Error(`no free font named ${family}`);
}

// One role's font -> { family, faces: [{ file, weight, style }] } with its files written to R2, or { adobe: family }
// for the kit to serve, or null for our standard fonts.
export async function resolveBrandFont(role, spec, { store, fetch: f = fetch, guard = refuseAddress, seen = new Map() } = {}) {
  if (!spec?.use) return null;
  if (spec.use === 'adobe') return { adobe: spec.family };
  const faces = spec.use === 'upload' ? (spec.rights ? spec.files || [] : []) : await googleFaces(spec.family, f);
  const out = [];
  for (const x of faces.slice(0, 12)) {
    try {
      let file = seen.get(x.url);
      if (!file) {
        const buf = await get(x.url, f, spec.use === 'upload' ? guard : async () => null);
        const fmt = fontFormat(buf);
        if (!fmt) continue;
        file = `${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12)}.${fmt}`;
        await store.put(`platform/bf/${file}`, buf, `font/${fmt}`);
        seen.set(x.url, file);
      }
      out.push({ file, weight: String(x.weight || '400'), style: x.style || 'normal' });
    } catch { /* one face that won't load leaves the others */ }
  }
  return out.length ? { family: BRAND_FAMILY[role], faces: out } : null;
}

// Both roles -> the record's fonts ({ heading, body, kit }); an Adobe font needs the studio's working kit with that
// family in it (adobe = { state, kit, families }), else that role stays standard until the kit has it.
export async function resolveBrandFonts(fonts, adobe, opts) {
  const out = {};
  for (const role of ['heading', 'body']) {
    const r = await resolveBrandFont(role, fonts?.[role], opts);
    if (!r) continue;
    if (r.adobe) {
      const css = adobe?.state === 'ok' && adobe.kit ? adobe.families?.[r.adobe]?.css : null;
      if (!css) continue;
      out[role] = { family: css, faces: [] };
      out.kit = adobe.kit;
    } else out[role] = r;
  }
  return Object.keys(out).length ? out : null;
}

// The studio's icon for the Tour pill (schema-brand-icon.sql): fetched from the address the brand reader found (the
// studio's own site), checked to be a picture, kept in R2 at platform/bi/<hash>.<ext> and served from /_p/bi/.
export function iconFormat(buf) {
  const h = buf.subarray(0, 12);
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return ['png', 'image/png'];
  if (h[0] === 0xff && h[1] === 0xd8) return ['jpg', 'image/jpeg'];
  if (h.toString('latin1', 0, 4) === 'GIF8') return ['gif', 'image/gif'];
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
  if (h[0] === 0 && h[1] === 0 && h[2] === 1 && h[3] === 0) return ['ico', 'image/x-icon'];
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!doctype[^>]*>\s*)?<svg[\s>]/i.test(buf.subarray(0, 2000).toString('utf8'))) return ['svg', 'image/svg+xml'];
  return null;
}
export async function resolveBrandIcon(url, { store, fetch: f = fetch, guard = refuseAddress } = {}) {
  if (!url) return null;
  const buf = await get(url, f, guard);
  if (buf.length > 1e6) throw new Error('icon too large');
  const fmt = iconFormat(buf);
  if (!fmt) throw new Error('not a picture');
  const file = `${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12)}.${fmt[0]}`;
  await store.put(`platform/bi/${file}`, buf, fmt[1]);
  return file;
}
