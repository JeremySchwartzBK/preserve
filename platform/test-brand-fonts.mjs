// Brand fonts (brand-fonts.mjs) against stand-ins for Google Fonts and a studio's site.
// Run: node platform/test-brand-fonts.mjs
import { resolveBrandFonts, latinFaces, fontFormat, resolveBrandIcon, iconFormat } from './brand-fonts.mjs';

let fails = 0;
const ok = (name, cond) => { if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', name); };
const woff2 = (n) => Buffer.concat([Buffer.from('wOF2'), Buffer.from([n])]);
const GCSS = (fam) => `/* cyrillic */\n@font-face {\n  font-family: '${fam}';\n  font-style: normal;\n  font-weight: 400;\n  src: url(https://fonts.gstatic.com/s/x/cyr.woff2) format('woff2');\n}\n/* latin */\n@font-face {\n  font-family: '${fam}';\n  font-style: normal;\n  font-weight: 400;\n  src: url(https://fonts.gstatic.com/s/x/l400.woff2) format('woff2');\n}\n/* latin */\n@font-face {\n  font-family: '${fam}';\n  font-style: normal;\n  font-weight: 700;\n  src: url(https://fonts.gstatic.com/s/x/l700.woff2) format('woff2');\n}\n`;
const asked = [];
const f = async (url, init = {}) => {
  asked.push(url);
  const u = new URL(url);
  if (u.host === 'fonts.googleapis.com') return u.search.includes('ital') ? new Response('missing', { status: 400 }) : new Response(GCSS('Bitter'));
  if (u.pathname.endsWith('l400.woff2')) return new Response(woff2(1));
  if (u.pathname.endsWith('l700.woff2')) return new Response(woff2(2));
  if (u.pathname === '/move.woff') return new Response('', { status: 302, headers: { location: 'http://10.0.0.1/s.woff' } });
  if (u.pathname === '/s.woff') return new Response(Buffer.concat([Buffer.from('wOFF'), Buffer.from([3])]));
  if (u.pathname === '/page.html') return new Response('<html>');
  if (u.pathname === '/favicon.png') return new Response(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]));
  if (u.pathname === '/icon.svg') return new Response('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  if (u.pathname === '/icon-move.png') return new Response('', { status: 302, headers: { location: 'http://10.0.0.1/i.png' } });
  return new Response('', { status: 404 });
};
const guard = async (url) => (new URL(url).hostname.startsWith('10.') ? 'private address' : null);
const put = [];
const store = { put: async (k, b, t) => put.push([k, t]) };

ok('latin faces only', latinFaces(GCSS('X')).length === 2);
ok('format from the file itself', fontFormat(woff2(0)) === 'woff2' && fontFormat(Buffer.from('<html>')) === null);

const free = await resolveBrandFonts({ heading: { use: 'free', family: 'Bitter' } }, null, { store, fetch: f, guard });
ok('free font: fewer weights when Google refuses the full set', asked.some((a) => a.includes('wght@400;700')));
ok('free font: two latin files kept under our own name', free.heading.family === 'Preserve Brand Heading' && free.heading.faces.length === 2 && put.every(([k, t]) => /^platform\/bf\/[0-9a-f]{12}\.woff2$/.test(k) && t === 'font/woff2'));
ok('free font: body left standard', !free.body && !free.kit);

const up = await resolveBrandFonts({ body: { use: 'upload', family: 'Sailec', rights: true, files: [
  { url: 'https://studio.com/s.woff', weight: '400', style: 'normal' },
  { url: 'https://studio.com/move.woff', weight: '700', style: 'normal' },
  { url: 'https://studio.com/page.html', weight: '500', style: 'normal' }] } }, null, { store, fetch: f, guard });
ok('upload: the real font kept, a redirect to a private address and a non-font skipped', up.body.faces.length === 1 && /\.woff$/.test(up.body.faces[0].file) && !asked.some((a) => a.includes('10.0.0.1')));
const noRights = await resolveBrandFonts({ body: { use: 'upload', family: 'Sailec', files: [{ url: 'https://studio.com/s.woff' }] } }, null, { store, fetch: f, guard });
ok('upload without the studio\'s word: standard', noRights === null);

const adobe = { state: 'ok', kit: 'abc1234', families: { 'proxima-nova': { id: 'vcsm', css: 'proxima-nova-1' } } };
const ad = await resolveBrandFonts({ heading: { use: 'adobe', family: 'proxima-nova' }, body: { use: 'adobe', family: 'freight-sans' } }, adobe, { store, fetch: f, guard });
ok('adobe: served by the kit under its kit name', ad.kit === 'abc1234' && ad.heading.family === 'proxima-nova-1' && ad.heading.faces.length === 0);
ok('adobe: a family not in the kit yet stays standard', !ad.body);
ok('adobe: a lapsed connection means standard', (await resolveBrandFonts({ heading: { use: 'adobe', family: 'proxima-nova' } }, { ...adobe, state: 'key-refused' }, { store, fetch: f, guard })) === null);

// The studio's icon for the Tour pill.
ok('icon format from the file itself', iconFormat(Buffer.from([0, 0, 1, 0, 1]))[0] === 'ico' && iconFormat(Buffer.from('<html><svg>')) === null);
put.length = 0;
ok('icon: a PNG kept under its own name', /^[0-9a-f]{12}\.png$/.test(await resolveBrandIcon('https://studio.com/favicon.png', { store, fetch: f, guard })) && /^platform\/bi\/[0-9a-f]{12}\.png$/.test(put[0][0]) && put[0][1] === 'image/png');
ok('icon: an SVG kept as one', /\.svg$/.test(await resolveBrandIcon('https://studio.com/icon.svg', { store, fetch: f, guard })));
ok('icon: a page is not a picture', await resolveBrandIcon('https://studio.com/page.html', { store, fetch: f, guard }).then(() => false, (e) => /not a picture/.test(e.message)));
ok('icon: a redirect to a private address is refused', await resolveBrandIcon('https://studio.com/icon-move.png', { store, fetch: f, guard }).then(() => false, (e) => /refused/.test(e.message)));
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
