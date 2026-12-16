// A background video box is left out of picture comparisons (lib.mjs VIDEO_AREAS, check.mjs videoMask). The provider
// often will not start such a film in our browser: one look at the live page shows it, the next a blank box, and the
// copy shows its still, so a copy that matched was held for most of its first screen "differing" (22nd of Never's
// YouTube hero, Soda Creek spot check 2026-12-15, gap row 207). The stand-in pages: the live one with the
// template's box blank, the copy with our marked box and its still. Compared plainly they differ by the size of the
// box; with the video areas of the copy left out they are the same. Usage: node test-mask-background-video.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { VIDEO_AREAS } from './lib.mjs';
import { diffPct } from './check.mjs';

const pg = (box) => `<!doctype html><body style="margin:0"><div style="height:80px;background:#fff">Menu</div><section style="position:relative;height:400px">${box}</section><p style="margin:20px">Words below</p>`;
const live = pg('<div class="sqs-video-background" data-config-url="https://www.youtube.com/watch?v=abcdefghijk" style="position:absolute;inset:0"><div id="player"></div></div>');
const copy = pg('<div class="ps-video-background" data-config-url="" data-pv-bgvideo="{&quot;p&quot;:&quot;youtube&quot;}" style="position:absolute;inset:0"><i style="position:absolute;inset:0;background:linear-gradient(45deg,#c33,#33c)"></i></div>');
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-bgv-')), a = path.join(dir, 'a.png'), b = path.join(dir, 'b.png');
const areas = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((v) => { const r = v.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; }), VIDEO_AREAS);
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
await page.setContent(live); await page.screenshot({ path: a });
assert.deepEqual((await areas(page)).map((r) => [r.x, r.y, r.w, r.h]), [[0, 80, 1000, 400]], 'the template\'s box on the live page');
await page.setContent(copy); await page.screenshot({ path: b });
const mask = await areas(page);
assert.deepEqual(mask.map((r) => [r.x, r.y, r.w, r.h]), [[0, 80, 1000, 400]], 'our box in the copy');
const plain = await diffPct(a, b, null, [], 1), left = await diffPct(a, b, null, mask, 1);
assert.ok(plain.pct > 50, `compared plainly the box differs (${plain.pct}%)`);
assert.ok(left.pct < 4, `left out, the pages are the same but for the blurred rim of the box (${left.pct}%)`);
await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(`ok: a background video box is left out of picture comparisons (${plain.pct}% -> ${left.pct}%)`);
