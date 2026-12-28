// A stylesheet on the site's own host that names pictures on another host brings them into the copy: the export asks
// for it as the built page does, so the capture server places the other host's addresses (server.mjs). Asked for with
// no page behind it, the sheet kept "//cdn.example.net/flags.png" as written and the clean-up took it out, and the
// flag beside the country name was gone (Murs du Temps, Shopify working set, 2026-12-28).
// Usage: node test-export-own-host-css.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { buildVariant } from './build.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-ownhost-')), site = path.join(dir, 'site'), out = path.join(dir, 'out');
fs.mkdirSync(path.join(site, 'raw'), { recursive: true });
const page = '<!doctype html><html><head><title>t</title><link rel="stylesheet" href="//shop.example.com/cdn/flags.css"></head><body><p>Shop</p><i class="flag" style="display:block;width:20px;height:20px"></i></body></html>';
for (const f of ['rendered-desktop.html', 'rendered-mobile.html', 'server.html']) fs.writeFileSync(path.join(site, f), page);
fs.writeFileSync(path.join(site, 'raw', 'css1'), '.flag{background:image-set(url(//cdn.example.net/flags.png?v=1) 1x,url(//cdn.example.net/flags-2x.png?v=1) 2x) no-repeat}');
for (const [f, w] of [['png1', 20], ['png2', 40]]) fs.writeFileSync(path.join(site, 'raw', f), await sharp({ create: { width: w, height: w, channels: 3, background: '#24a' } }).png().toBuffer());
const saved = (file, ct, type) => ({ status: 200, ct, file, type, size: 100 });
fs.writeFileSync(path.join(site, 'manifest.json'), JSON.stringify({
  'https://shop.example.com/cdn/flags.css': saved('css1', 'text/css', 'stylesheet'),
  'https://cdn.example.net/flags.png?v=1': saved('png1', 'image/png', 'image'), 'https://cdn.example.net/flags-2x.png?v=1': saved('png2', 'image/png', 'image'),
}));
fs.writeFileSync(path.join(site, 'capture-info.json'), JSON.stringify({ url: 'https://shop.example.com/', finalUrl: 'https://shop.example.com/' }));
buildVariant(site, 'frozen-opt', { hosts: new Set(['cdn.example.net']), siteHost: 'shop.example.com' });
const sheet = (off) => {
  const o = path.join(out, off || 'on');
  execFileSync('node', [new URL('./export-static.mjs', import.meta.url).pathname, site, 't', o], { stdio: 'ignore', timeout: 120000, env: { ...process.env, PRESERVE_PLATFORM: 'shopify', PRESERVE_OFF: off } });
  const a = path.join(o, 't', 'a'); return fs.readdirSync(a).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(a, f), 'utf8')).join('\n');
};
const on = sheet(''), off = sheet('cssAsked');
assert.match(on, /image-set\(url\([0-9a-f]{12}\.\w+\) 1x,\s*url\([0-9a-f]{12}\.\w+\) 2x\)/, 'both pictures are in the copy: ' + on);
assert.match(off, /cdn\.example\.net/, 'the rule off: the address is left as written, as before');
fs.rmSync(dir, { recursive: true, force: true });
console.log('export own-host stylesheet: ok');
