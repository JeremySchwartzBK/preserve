// A stylesheet on the site's own host has its full addresses pointed at the saved files, like one on any other host:
// Woonhero's theme settings stylesheet names its fonts "//woonhero.nl/cdn/fonts/...", and the copy lost its text font
// and its icon font (Shopify round 2, 2026-12-10). Usage: node test-server-own-stylesheet.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from './server.mjs';
import { serverVariants } from './build.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvowncss-'));
fs.mkdirSync(path.join(dir, 'raw'));
// (No font file in this made-up capture: one would send the server off to sort the site's fonts first.)
const css = `@font-face{font-family:Poppins;src:url(//shop.example/cdn/fonts/poppins/p7.woff2) format("woff2")}
@font-face{font-family:i;src:url("https://shop.example/cdn/shop/t/8/assets/icons.woff2?v=1") format("woff2")}
.a{background:url(https://cdn.other.example/img/bg.png)}.b{background:url(dots.png)}`;
fs.writeFileSync(path.join(dir, 'raw', 'css'), css);
fs.writeFileSync(path.join(dir, 'raw', 'bg'), 'png');
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
  'https://shop.example/cdn/shop/t/8/assets/settings.css?v=3': { status: 200, ct: 'text/css', file: 'css', size: css.length, type: 'stylesheet' },
  'https://shop.example/cdn/shop/files/dot.png': { status: 200, ct: 'image/png', file: 'bg', size: 3, type: 'image' },
  'https://cdn.other.example/img/bg.png': { status: 200, ct: 'image/png', file: 'bg', size: 3, type: 'image' },
}));
fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: 'https://shop.example/', finalUrl: 'https://shop.example/' }));
const srv = await startServer(dir, 0, serverVariants());
const at = `http://127.0.0.1:${srv.port}`;
try {
  const t = await (await fetch(`${at}/cdn/shop/t/8/assets/settings.css?v=3`, { headers: { referer: `${at}/frozen-opt/mobile.html` } })).text();
  assert.ok(t.includes('url(/cdn/fonts/poppins/p7.woff2)'), 'an address that starts with two slashes and the site\'s host: ' + t);
  assert.ok(t.includes('url("/cdn/shop/t/8/assets/icons.woff2?v=1")'), 'a full address on the site\'s host');
  assert.ok(t.includes('url(/frozen-opt/x/cdn.other.example/img/bg.png)'), 'another host goes under the build that asked');
  assert.ok(t.includes('url(dots.png)'), 'an address beside the stylesheet is left as written');
  assert.ok(!/shop\.example/.test(t), 'the site\'s host is nowhere in it');
  assert.equal((await fetch(`${at}/cdn/shop/files/dot.png`)).status, 200, 'and a file on the site\'s own host is there to be had at such an address');
  // Asked for with no page behind it, only the site's own addresses are pointed home.
  const bare = await (await fetch(`${at}/cdn/shop/t/8/assets/settings.css?v=3`)).text();
  assert.ok(bare.includes('url(/cdn/fonts/poppins/p7.woff2)') && bare.includes('https://cdn.other.example/img/bg.png'), bare);
  console.log('server own stylesheet: ok');
} finally { srv.server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
