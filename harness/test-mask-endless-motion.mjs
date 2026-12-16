// Parts that an endless animation of the page's own styles keeps moving are left out of picture comparisons
// (lib.mjs ENDLESS_MOTION_RECTS, check.mjs videoMask). Jubilee Housing, Dec 15, gap row 226: a wall of small photos
// glides sideways across the first screen; the copy looks and moves the same and was held, because the photo of it was
// taken at another moment of the glide than the reference. The stand-in page: a clipped band whose long strip glides
// for ever (left out, as much of it as shows), a part that slides in once (kept), a part whose colour pulses for ever
// (kept: it stays where it is), and a small spinner (left out). Two photos of the page taken half a second apart differ in
// the band; with the boxes left out they are the same.
// Usage: node test-mask-endless-motion.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { ENDLESS_MOTION_RECTS } from './lib.mjs';
import { diffPct } from './check.mjs';

const html = `<!doctype html><style>body{margin:0}
@keyframes glide{from{transform:translateX(0)}to{transform:translateX(-1200px)}}
@keyframes once{from{transform:translateY(40px)}to{transform:none}}
@keyframes pulse{from{background-color:#246}to{background-color:#264}}
@keyframes spin{to{transform:rotate(360deg)}}
#band{position:absolute;left:100px;top:50px;width:600px;height:300px;overflow:hidden}
#strip{width:2400px;height:300px;background:repeating-linear-gradient(90deg,#c33 0 60px,#3c3 60px 140px,#33c 140px 200px);animation:glide 7s linear infinite}
#once{position:absolute;left:100px;top:400px;width:300px;height:80px;background:#888;animation:once .3s both}
#pulse{position:absolute;left:500px;top:400px;width:200px;height:80px;animation:pulse 60s infinite alternate}
#spin{position:absolute;left:800px;top:400px;width:40px;height:40px;border-radius:50%;background:conic-gradient(#000,#fff);animation:spin 1.3s linear infinite}
</style><div id="band"><div id="strip"></div></div><div id="once"></div><div id="pulse"></div><div id="spin"></div>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } }); await page.setContent(html); await page.waitForTimeout(600);
const rects = (await page.evaluate(ENDLESS_MOTION_RECTS)).map((r) => [r.x, r.y, r.w, r.h].map(Math.round)).sort((a, b) => a[0] - b[0]);
assert.equal(rects.length, 2, JSON.stringify(rects));
assert.deepEqual(rects[0], [100, 50, 600, 300], 'the band: what shows of the gliding strip');
assert.ok(Math.abs(rects[1][0] - 800) < 12 && rects[1][2] < 62, 'the spinner');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-mask-')), a = path.join(dir, 'a.png'), b = path.join(dir, 'b.png');
await page.screenshot({ path: a }); await page.waitForTimeout(500); await page.screenshot({ path: b });
const mask = await page.evaluate(ENDLESS_MOTION_RECTS);
const plain = await diffPct(a, b, null, [], 1), left = await diffPct(a, b, null, mask, 1);
assert.ok(plain.pct > 5, `two photos half a second apart differ in the band (${plain.pct}%)`);
assert.ok(left.pct < 1, `with the moving parts left out they are the same but for the blurred rim of the band (${left.pct}%)`);
await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(`ok: parts an endless animation moves are left out of picture comparisons (${plain.pct}% -> ${left.pct}%)`);
