// A widget's photo holds the widget only (capture.mjs shadowStills, other platforms): Goondiwindi Cotton's video
// carousel app was saved as a photo with the store's open menu panel (the header sticks to the top of the window and
// the mouse had been left where a menu link came to rest) and the app's own docked mini player in it. Here a sticky
// header with a panel that opens under the mouse, and a part the widget pins to the window from its shadow root, both
// stay out of the photo, and come back afterwards.
// Usage: node test-still-nothing-over.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
process.env.PRESERVE_PLATFORM = 'shopify';
const { shadowStills } = await import('./capture.mjs');

const html = `<!doctype html><html><head><style>
body{margin:0;background:#fff}
header{position:sticky;top:0;height:60px;background:#fff;z-index:5}
header a{display:block;width:100%;height:60px}
header .panel{position:absolute;top:60px;left:0;width:100%;height:200px;background:rgb(0,0,255);visibility:hidden}
header:hover .panel{visibility:visible}
.sp{height:1500px}
my-reel{display:block;height:400px;margin:0 20px}
</style></head><body><header><a href="#">Sale</a><div class="panel">Size 10</div></header><div class="sp"></div><my-reel></my-reel><div class="sp"></div>
<script>customElements.define('my-reel', class extends HTMLElement { connectedCallback() { const r = this.attachShadow({ mode: 'open' }); r.innerHTML = '<div style="height:400px;background:rgb(0,160,0)"></div><div id="dock" style="position:fixed;left:10px;bottom:10px;width:200px;height:300px;background:rgb(255,0,0)"></div>'; } });</script></body></html>`;
const b = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-still-'));
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.setContent(html);
  await p.mouse.move(500, 30); // where the header's link will be once the page has scrolled
  const info = {};
  await shadowStills(p, out, 'desktop', info);
  assert.ok(info.shadowStills && info.shadowStills['desktop-0.png'], 'the widget was photographed');
  const { data, info: im } = await sharp(path.join(out, 'stills', 'desktop-0.png')).raw().toBuffer({ resolveWithObject: true });
  let red = 0, blue = 0, green = 0;
  for (let i = 0; i < data.length; i += im.channels) { const [r, g, bl] = [data[i], data[i + 1], data[i + 2]]; if (r > 200 && g < 60 && bl < 60) red++; else if (bl > 200 && r < 60 && g < 60) blue++; else if (g > 120 && r < 60 && bl < 60) green++; }
  const all = im.width * im.height;
  assert.equal(blue, 0, 'no menu panel in the photo');
  assert.equal(red, 0, 'no docked player in the photo');
  assert.ok(green > all * 0.95, 'the widget itself fills the photo');
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('header')).opacity + getComputedStyle(document.querySelector('my-reel').shadowRoot.getElementById('dock')).opacity), '11', 'header and docked part are shown again');
  console.log('ok');
} finally { await b.close(); fs.rmSync(out, { recursive: true, force: true }); }
